-- Resolve dashboard visibility once. The dashboard still joins these IDs to
-- public.materials as the caller, so its existing RLS policies still apply.
-- Keep the indexed ID lookup inside the lateral query before evaluating RLS.
create function private.dashboard_material_inspection_flags(p_today date)
returns table (material_id uuid, needs_inspection boolean)
language sql
stable
security definer
set search_path = ''
as $function$
  with visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ), visible_materials as materialized (
    select material.id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    cross join visibility_context visibility
    where material.is_active
      and material.owner_snapshot ->> 'kind' is distinct from 'warehouse'
      and (select auth.uid()) is not null
      and (select public.has_permission('materials:material:view'))
      and (
        visibility.can_view_all
        or coalesce(material.owner_party_id,
          nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids)
        or (material.status = 'loaned' and coalesce(material.borrower_party_id,
          nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid) = any(visibility.visible_party_ids))
      )
  )
  select visible_materials.id, exists (
    select 1
    from public.material_safety_inspection_schedules schedule
    join lateral private.effective_material_safety_inspection_types(visible_materials.id) config
      on config.type_id = schedule.type_id and config.enabled
    where schedule.material_id = visible_materials.id
      and (schedule.due_date <= p_today or exists (
        select 1 from public.material_safety_inspections inspection
        where inspection.material_id = schedule.material_id
          and inspection.inspection_type_id = schedule.type_id
          and inspection.status = 'in_progress'
      ))
  )
  from visible_materials;
$function$;

revoke all on function private.dashboard_material_inspection_flags(date) from public, anon, service_role;
grant execute on function private.dashboard_material_inspection_flags(date) to authenticated;

-- Preserve the dashboard's caller permissions, document queries and JSON shape.
do $migration$
declare
  v_definition text := pg_catalog.pg_get_functiondef(
    'public.get_material_dashboard_summary(date)'::pg_catalog.regprocedure
  );
  v_snapshot text := 'with visible_material_snapshots as materialized (select * from private.current_visible_active_material_model_snapshots(null::uuid)), month_series as (';
  v_materials text := $sql$      material.owner_snapshot
    from public.materials material
    join visible_material_snapshots snapshot_rows
      on snapshot_rows.material_id = material.id
    where material.owner_snapshot ->> 'kind' is distinct from 'warehouse'
  ), materials_needing_inspection as materialized (
    select material_id from private.materials_with_safety_inspections_due(v_today)
  ), classified_materials as materialized (
    select material.*, (due.material_id is not null) as needs_inspection
    from visible_materials material
    left join materials_needing_inspection due on due.material_id = material.id$sql$;
begin
  if pg_catalog.strpos(v_definition, v_snapshot) = 0
    or pg_catalog.strpos(v_definition, v_materials) = 0 then
    raise exception 'Unexpected dashboard material query';
  end if;

  v_definition := pg_catalog.replace(v_definition, v_snapshot, 'with month_series as (');
  v_definition := pg_catalog.replace(v_definition, v_materials, $sql$      material.owner_snapshot,
      flags.needs_inspection
    from private.dashboard_material_inspection_flags(v_today) flags
    cross join lateral (
      select scoped_material.*
      from public.materials scoped_material
      where scoped_material.id = flags.material_id
      offset 0
    ) material
  ), classified_materials as (
    select * from visible_materials$sql$);

  execute v_definition;
end;
$migration$;
