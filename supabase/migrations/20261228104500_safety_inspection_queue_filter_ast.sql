-- Add unified `filter` AST support and `inspectionTypes` options catalog
-- to `private.list_materials_requiring_safety_inspection`.

create or replace function private.list_materials_requiring_safety_inspection(
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(nullif(p_filters ->> 'page', '')::integer, 1), 1);
  v_page_size integer := least(greatest(coalesce(nullif(p_filters ->> 'pageSize', '')::integer, 25), 1), 100);
  v_search text := nullif(pg_catalog.btrim(p_filters ->> 'search'), '');
  v_status text := nullif(p_filters ->> 'status', '');
  v_owner_party_id uuid := nullif(p_filters ->> 'ownerPartyId', '')::uuid;
  v_today date := (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_account_type text;
  v_external_organization_id uuid;
  v_current_department_id text;
  v_current_team_id text;
  v_department_id uuid;
  v_team_id uuid;
  v_access_scopes text[] := '{}'::text[];
  v_owner_filter_types text[] := '{}'::text[];
  v_ast_sql text := private.compile_filter_ast(
    p_filters -> 'filter',
    '{
      "status": { "expr": "base.status", "type": "enum" },
      "code": { "expr": "base.code", "type": "text" },
      "name": { "expr": "base.name", "type": "text" },
      "typeId": { "expr": "base.type_id", "type": "uuid" },
      "lastInspectedAt": { "expr": "(base.last_inspected_at at time zone ''Asia/Ho_Chi_Minh'')::date", "type": "date" },
      "nextDueDate": { "expr": "base.due_date", "type": "date" }
    }'::jsonb
  );
  v_result jsonb;
begin
  if (select auth.uid()) is null
    or not public.has_permission('materials:material:view') then
    raise exception 'Permission denied to view material safety inspections'
      using errcode = '42501';
  end if;

  select profile.account_type, profile.external_organization_id
  into v_account_type, v_external_organization_id
  from public.user_profiles profile
  where profile.id = (select auth.uid());

  select current_employee.department_id, current_employee.team_id
  into v_current_department_id, v_current_team_id
  from private.current_account_eps_employee() current_employee;

  if v_current_department_id is not null then
    select party.id into v_department_id
    from public.material_custodians party
    where party.type = 'department'
      and party.source_type = 'eps_department'
      and party.source_id = v_current_department_id
      and party.is_active
    limit 1;
  end if;

  if v_current_team_id is not null then
    select party.id into v_team_id
    from public.material_custodians party
    where party.type = 'team'
      and party.source_type = 'eps_team'
      and party.source_id = v_current_team_id
      and party.is_active
    limit 1;
  end if;

  select coalesce(
    array_agg(distinct role_permission.scope)
      filter (where role_permission.scope is not null),
    '{}'::text[]
  )
  into v_access_scopes
  from public.user_roles assignment
  join public.roles role_record
    on role_record.id = assignment.role_id and role_record.is_active
  join public.role_permissions role_permission
    on role_permission.role_id = role_record.id
   and role_permission.permission_code = 'materials:material:view'
  join public.permission_definitions definition
    on definition.code = role_permission.permission_code
   and definition.is_active
  where assignment.user_id = (select auth.uid());

  if v_account_type = 'eps' and 'all' = any(v_access_scopes) then
    v_owner_filter_types := v_owner_filter_types || array['department', 'person']::text[];
  end if;

  if 'department' = any(v_access_scopes)
    and not ('all' = any(v_access_scopes))
  then
    if v_account_type = 'external' and v_external_organization_id is not null then
      v_owner_filter_types := v_owner_filter_types || array['external']::text[];
    elsif v_account_type = 'eps' and v_department_id is not null then
      v_owner_filter_types := v_owner_filter_types || array['person', 'team']::text[];
    end if;
  end if;

  if v_account_type = 'eps'
    and 'team' = any(v_access_scopes)
    and not ('all' = any(v_access_scopes))
    and not ('department' = any(v_access_scopes))
    and v_team_id is not null
  then
    v_owner_filter_types := v_owner_filter_types || array['person']::text[];
  end if;

  if 'assigned_warehouses' = any(v_access_scopes) then
    v_owner_filter_types := v_owner_filter_types || array['warehouse']::text[];
  end if;

  select coalesce(array_agg(distinct owner_type), '{}'::text[])
  into v_owner_filter_types
  from pg_catalog.unnest(v_owner_filter_types) as owner_types(owner_type);

  execute format(
    $q$
    with recursive visibility_context as materialized (
      select * from private.current_material_visibility_context()
    ), visible_pairs as materialized (
      select
        material.id,
        config.type_id,
        config.name as type_name,
        config.checklist,
        config.interval_value,
        config.interval_unit,
        material.code,
        coalesce(nullif(pg_catalog.btrim(material.name_override), ''),
          nullif(material.model_snapshot ->> 'name', ''), material.code) as name,
        material.model_id,
        model.group_id,
        material.owner_snapshot,
        schedule.anchor_date,
        schedule.due_date,
        latest.inspected_at as last_inspected_at,
        active.id as active_inspection_id
      from public.materials material
      join public.material_models model on model.id = material.model_id
      cross join visibility_context visibility
      join lateral private.effective_material_safety_inspection_types(material.id) config
        on config.enabled and config.interval_value is not null
        and config.interval_unit is not null
      join public.material_safety_inspection_schedules schedule
        on schedule.material_id = material.id and schedule.type_id = config.type_id
      left join lateral (
        select inspection.inspected_at
        from public.material_safety_inspections inspection
        where inspection.material_id = material.id
          and inspection.inspection_type_id = config.type_id
          and inspection.status = 'completed'
        order by inspection.inspected_at desc, inspection.id desc
        limit 1
      ) latest on true
      left join lateral (
        select inspection.id
        from public.material_safety_inspections inspection
        where inspection.material_id = material.id
          and inspection.inspection_type_id = config.type_id
          and inspection.status = 'in_progress'
        order by inspection.created_at, inspection.id
        limit 1
      ) active on true
      where material.is_active
        and (
          visibility.can_view_all
          or coalesce(material.owner_party_id, nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids)
          or (material.status = 'loaned' and coalesce(material.borrower_party_id,
            nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids))
        )
        and ($1 is null
          or material.owner_party_id = $1
          or material.owner_snapshot ->> 'departmentId' = $1::text
          or material.owner_snapshot ->> 'teamId' = $1::text
          or material.owner_snapshot ->> 'employeeId' = $1::text)
    ), inspection_types as (
      select distinct on (type_id)
        type_id as id,
        type_name as name
      from visible_pairs
      order by type_id, type_name
    ), calculated_base as (
      select visible_pairs.*,
        case when active_inspection_id is not null then 'in_progress'
          when due_date <= $2 then 'due' else 'upcoming' end as status
      from visible_pairs
      where ($3 is null or code ilike '%%' || $3 || '%%'
        or name ilike '%%' || $3 || '%%')
    ), calculated as (
      select base.*
      from calculated_base base
      where (%s)
    ), group_filtered as (
      select * from calculated
      where $4 -> 'groupIds' is null or exists (
          select 1
          from pg_catalog.jsonb_array_elements_text(
            case when pg_catalog.jsonb_typeof($4 -> 'groupIds') = 'array'
              then $4 -> 'groupIds' else '[]'::jsonb end
          ) selected(group_id)
          where selected.group_id = calculated.group_id::text
        )
    ), group_ancestors as (
      select group_row.id as descendant_id, group_row.id as ancestor_id
      from public.material_groups group_row
      union all
      select child.id, ancestor.ancestor_id
      from group_ancestors ancestor
      join public.material_groups child on child.parent_id = ancestor.descendant_id
    ), group_counts as (
      select ancestor.ancestor_id as group_id, count(pair.id)::integer as count
      from group_ancestors ancestor
      left join calculated pair on pair.group_id = ancestor.descendant_id
      group by ancestor.ancestor_id
    ), status_filtered as (
      select * from group_filtered where $5 is null or status = $5
    ), page_items as (
      select * from status_filtered
      order by case status when 'due' then 0 when 'in_progress' then 1 else 2 end,
        due_date, code, id, type_id
      offset ($6 - 1) * $7 limit $7
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id,
        'typeId', type_id,
        'typeName', type_name,
        'code', code,
        'name', name,
        'lastInspectedAt', last_inspected_at,
        'nextDueDate', due_date,
        'daysRemaining', due_date - $2,
        'status', status,
        'activeInspectionId', active_inspection_id,
        'hasChecklist', coalesce(jsonb_array_length(checklist), 0) > 0
      ) order by case status when 'due' then 0 when 'in_progress' then 1 else 2 end,
        due_date, code, id, type_id) from page_items), '[]'::jsonb),
      'total', (select count(*)::integer from status_filtered),
      'page', $6,
      'pageSize', $7,
      'inspectionTypes', coalesce((
        select jsonb_agg(jsonb_build_object('id', type.id, 'name', type.name)
          order by lower(type.name) collate "vi-x-icu", type.id)
        from inspection_types type
      ), '[]'::jsonb),
      'groupCounts', coalesce((select jsonb_object_agg(group_id::text, count) from group_counts), '{}'::jsonb),
      'groupCountsTotal', (select count(*)::integer from calculated),
      'ownerFilter', pg_catalog.jsonb_build_object(
        'types', pg_catalog.to_jsonb($8::text[]),
        'departmentId', case
          when $9 = 'eps'
            and 'all' <> all($10::text[])
            and 'department' = any($10::text[])
            then $11
          else null
        end,
        'teamId', case
          when $9 = 'eps'
            and 'all' <> all($10::text[])
            and 'department' <> all($10::text[])
            and 'team' = any($10::text[])
            then $12
          else null
        end
      ),
      'summary', jsonb_build_object(
        'total', (select count(*)::integer from group_filtered),
        'due', (select count(*)::integer from group_filtered where status = 'due'),
        'upcoming', (select count(*)::integer from group_filtered where status = 'upcoming'),
        'inProgress', (select count(*)::integer from group_filtered where status = 'in_progress')
      )
    )
    $q$,
    v_ast_sql
  )
  into v_result
  using
    v_owner_party_id,
    v_today,
    v_search,
    coalesce(p_filters, '{}'::jsonb),
    v_status,
    v_page,
    v_page_size,
    v_owner_filter_types,
    v_account_type,
    v_access_scopes,
    v_department_id,
    v_team_id;

  return v_result;
end;
$$;
