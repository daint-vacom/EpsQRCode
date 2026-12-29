-- Report RPC: Rà soát mã liên kết trùng (duplicate linked codes audit)
-- Checks public.materials.linked_codes and public.material_models.linked_codes
-- ignoring code label/type (case-insensitive trimmed value comparison).
-- Detects both within-record duplicates and cross-record duplicates across
-- materials and material models, respecting caller permissions and material
-- visibility scope once per request.

create or replace function public.list_duplicate_linked_codes(
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_can_view_materials boolean := coalesce((select public.has_permission('materials:material:view')), false);
  v_can_view_models boolean := coalesce((select public.has_permission('material_catalog:material_model:view')), false);
  v_filters jsonb := coalesce(p_filters, '{}'::jsonb);
  v_search text := nullif(btrim(coalesce(v_filters ->> 'search', '')), '');
  v_search_pattern text := case
    when nullif(btrim(coalesce(v_filters ->> 'search', '')), '') is not null
      then '%' || replace(replace(replace(btrim(v_filters ->> 'search'), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    else null
  end;
  v_conflict_scope text := lower(btrim(coalesce(v_filters ->> 'conflictScope', 'all')));
  v_page integer := greatest(1, coalesce(nullif(v_filters ->> 'page', '')::integer, 1));
  v_page_size integer := least(100, greatest(1, coalesce(nullif(v_filters ->> 'pageSize', '')::integer, 25)));
  v_offset integer := (v_page - 1) * v_page_size;
  v_result jsonb;
begin
  if v_uid is null or (not v_can_view_materials and not v_can_view_models) then
    raise exception 'Permission denied to view duplicate linked codes report'
      using errcode = '42501';
  end if;

  if v_conflict_scope not in (
    'all',
    'within_record',
    'across_records',
    'mixed',
    'materials_only',
    'models_only'
  ) then
    v_conflict_scope := 'all';
  end if;

  with visibility_context as materialized (
    select
      vc.can_view_all,
      vc.visible_party_ids
    from private.current_material_visibility_context() vc
    where v_can_view_materials
  ),
  raw_entries as materialized (
    select
      'model'::text as entity_type,
      mm.id as entity_id,
      mm.code as entity_code,
      mm.name as entity_name,
      mm.is_active,
      null::text as model_code,
      null::text as owner_name,
      item.ordinality::integer as entry_index,
      btrim(coalesce(item.value ->> 'label', '')) as code_label,
      btrim(coalesce(item.value ->> 'value', '')) as raw_value,
      lower(btrim(coalesce(item.value ->> 'value', ''))) as normalized_value
    from public.material_models mm
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(mm.linked_codes) = 'array' then mm.linked_codes else '[]'::jsonb end
    ) with ordinality as item(value, ordinality)
    where v_can_view_models
      and jsonb_typeof(item.value) = 'object'
      and nullif(btrim(coalesce(item.value ->> 'value', '')), '') is not null

    union all

    select
      'material'::text as entity_type,
      m.id as entity_id,
      m.code as entity_code,
      coalesce(nullif(btrim(m.name_override), ''), nullif(btrim(m.model_snapshot ->> 'name'), ''), mm.name, m.code) as entity_name,
      m.is_active,
      coalesce(nullif(btrim(m.model_snapshot ->> 'code'), ''), mm.code) as model_code,
      nullif(btrim(m.owner_snapshot ->> 'name'), '') as owner_name,
      item.ordinality::integer as entry_index,
      btrim(coalesce(item.value ->> 'label', '')) as code_label,
      btrim(coalesce(item.value ->> 'value', '')) as raw_value,
      lower(btrim(coalesce(item.value ->> 'value', ''))) as normalized_value
    from public.materials m
    cross join visibility_context vis
    left join public.material_models mm on mm.id = m.model_id
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(m.linked_codes) = 'array' then m.linked_codes else '[]'::jsonb end
    ) with ordinality as item(value, ordinality)
    where v_can_view_materials
      and (
        vis.can_view_all
        or coalesce(m.owner_party_id, nullif(m.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        or (
          m.status = 'loaned'
          and coalesce(m.borrower_party_id, nullif(m.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(vis.visible_party_ids)
        )
      )
      and jsonb_typeof(item.value) = 'object'
      and nullif(btrim(coalesce(item.value ->> 'value', '')), '') is not null
  ),
  entry_counts as materialized (
    select
      re.*,
      count(*) over (partition by re.normalized_value)::integer as total_occurrence_count,
      count(*) over (partition by re.normalized_value, re.entity_type, re.entity_id)::integer as record_occurrence_count
    from raw_entries re
  ),
  duplicate_entries as materialized (
    select *
    from entry_counts ec
    where ec.total_occurrence_count >= 2
  ),
  duplicate_groups as materialized (
    select
      de.normalized_value,
      (array_agg(de.raw_value order by case de.entity_type when 'model' then 0 else 1 end, lower(de.entity_code), de.entry_index))[1] as display_value,
      count(*)::integer as occurrence_count,
      count(distinct (de.entity_type || ':' || de.entity_id::text))::integer as entity_count,
      count(distinct de.entity_id) filter (where de.entity_type = 'material')::integer as material_count,
      count(distinct de.entity_id) filter (where de.entity_type = 'model')::integer as model_count,
      bool_or(de.record_occurrence_count >= 2) as has_within_record_duplicate,
      (
        count(*) filter (where de.entity_type = 'material') > 0
        and count(*) filter (where de.entity_type = 'model') > 0
      ) as has_mixed_entity_types,
      coalesce(
        array_agg(distinct de.code_label order by de.code_label) filter (where de.code_label <> ''),
        '{}'::text[]
      ) as distinct_labels
    from duplicate_entries de
    group by de.normalized_value
  ),
  summary_agg as (
    select
      count(*)::integer as duplicate_code_count,
      coalesce(sum(dg.occurrence_count), 0)::integer as total_occurrence_count,
      count(*) filter (where dg.has_within_record_duplicate)::integer as within_record_code_count,
      count(*) filter (where dg.entity_count >= 2)::integer as across_records_code_count,
      count(*) filter (where dg.has_mixed_entity_types)::integer as mixed_entity_code_count,
      (select count(distinct de.entity_id)::integer from duplicate_entries de where de.entity_type = 'material') as affected_material_count,
      (select count(distinct de.entity_id)::integer from duplicate_entries de where de.entity_type = 'model') as affected_model_count
    from duplicate_groups dg
  ),
  filtered_groups as materialized (
    select dg.*
    from duplicate_groups dg
    where (
      v_conflict_scope = 'all'
      or (v_conflict_scope = 'within_record' and dg.has_within_record_duplicate)
      or (v_conflict_scope = 'across_records' and dg.entity_count >= 2)
      or (v_conflict_scope = 'mixed' and dg.has_mixed_entity_types)
      or (v_conflict_scope = 'materials_only' and dg.material_count > 0 and dg.model_count = 0)
      or (v_conflict_scope = 'models_only' and dg.model_count > 0 and dg.material_count = 0)
    )
    and (
      v_search is null
      or dg.display_value ilike v_search_pattern escape '\'
      or dg.normalized_value ilike v_search_pattern escape '\'
      or exists (
        select 1
        from duplicate_entries de
        where de.normalized_value = dg.normalized_value
          and (
            de.raw_value ilike v_search_pattern escape '\'
            or de.code_label ilike v_search_pattern escape '\'
            or de.entity_code ilike v_search_pattern escape '\'
            or de.entity_name ilike v_search_pattern escape '\'
            or coalesce(de.model_code, '') ilike v_search_pattern escape '\'
            or coalesce(de.owner_name, '') ilike v_search_pattern escape '\'
          )
      )
    )
  ),
  paged_groups as materialized (
    select fg.*
    from filtered_groups fg
    order by
      fg.occurrence_count desc,
      fg.entity_count desc,
      fg.normalized_value asc
    offset v_offset
    limit v_page_size
  ),
  paged_items as (
    select
      jsonb_build_object(
        'normalizedValue', pg.normalized_value,
        'displayValue', pg.display_value,
        'occurrenceCount', pg.occurrence_count,
        'entityCount', pg.entity_count,
        'materialCount', pg.material_count,
        'modelCount', pg.model_count,
        'hasWithinRecordDuplicate', pg.has_within_record_duplicate,
        'hasMixedEntityTypes', pg.has_mixed_entity_types,
        'distinctLabels', to_jsonb(pg.distinct_labels),
        'entries', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'entityType', de.entity_type,
              'entityId', de.entity_id,
              'entityCode', de.entity_code,
              'entityName', de.entity_name,
              'isActive', de.is_active,
              'entryIndex', de.entry_index,
              'label', de.code_label,
              'value', de.raw_value,
              'isWithinRecordDuplicate', de.record_occurrence_count >= 2,
              'modelCode', de.model_code,
              'ownerName', de.owner_name
            )
            order by
              case de.entity_type when 'model' then 0 else 1 end,
              lower(de.entity_code),
              de.entity_id,
              de.entry_index
          )
          from duplicate_entries de
          where de.normalized_value = pg.normalized_value
        ), '[]'::jsonb)
      ) as item_json,
      pg.occurrence_count,
      pg.entity_count,
      pg.normalized_value
    from paged_groups pg
  )
  select jsonb_build_object(
    'summary', (
      select jsonb_build_object(
        'duplicateCodeCount', sa.duplicate_code_count,
        'totalOccurrenceCount', sa.total_occurrence_count,
        'withinRecordCodeCount', sa.within_record_code_count,
        'acrossRecordsCodeCount', sa.across_records_code_count,
        'mixedEntityCodeCount', sa.mixed_entity_code_count,
        'affectedMaterialCount', sa.affected_material_count,
        'affectedModelCount', sa.affected_model_count
      )
      from summary_agg sa
    ),
    'items', coalesce((
      select jsonb_agg(
        pi.item_json
        order by pi.occurrence_count desc, pi.entity_count desc, pi.normalized_value asc
      )
      from paged_items pi
    ), '[]'::jsonb),
    'total', (select count(*)::integer from filtered_groups),
    'page', v_page,
    'pageSize', v_page_size
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.list_duplicate_linked_codes(jsonb) from public, anon;
grant execute on function public.list_duplicate_linked_codes(jsonb) to authenticated;

notify pgrst, 'reload schema';
