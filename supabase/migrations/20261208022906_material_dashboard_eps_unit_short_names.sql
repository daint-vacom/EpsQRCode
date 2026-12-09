do $migration$
declare
  v_definition text := pg_catalog.pg_get_functiondef(
    'public.get_material_dashboard_summary(date)'::pg_catalog.regprocedure
  );
  v_cte_start integer;
  v_select_start integer;
  v_old_json text := $old_json$
          'unitName', eps_unit_counts.unit_name,
          'checkedCount', eps_unit_counts.checked_count,
$old_json$;
  v_new_json text := $new_json$
          'unitName', eps_unit_counts.unit_name,
          'unitShortName', eps_unit_counts.unit_short_name,
          'checkedCount', eps_unit_counts.checked_count,
$new_json$;
begin
  v_cte_start := pg_catalog.strpos(v_definition, '  ), eps_unit_counts as (');
  v_select_start := v_cte_start + pg_catalog.strpos(
    pg_catalog.substr(v_definition, v_cte_start),
    $anchor$
  select pg_catalog.jsonb_build_object($anchor$
  ) - 1;

  if v_cte_start = 0 or v_select_start <= v_cte_start then
    raise exception 'Dashboard EPS unit counts query was not found';
  end if;

  v_definition := pg_catalog.overlay(
    v_definition,
    $replacement$  ), eps_unit_counts as (
    select
      coalesce(
        nullif(material.owner_snapshot ->> 'teamId', ''),
        nullif(material.owner_snapshot ->> 'departmentId', ''),
        'unassigned'
      ) as unit_id,
      coalesce(
        nullif(pg_catalog.btrim(material.owner_snapshot ->> 'teamName'), ''),
        nullif(pg_catalog.btrim(material.owner_snapshot ->> 'departmentName'), ''),
        'Chưa xác định đơn vị EPS'
      ) as unit_name,
      coalesce(
        nullif(pg_catalog.btrim(max(eps_unit.short_name)), ''),
        coalesce(
          nullif(pg_catalog.btrim(material.owner_snapshot ->> 'teamName'), ''),
          nullif(pg_catalog.btrim(material.owner_snapshot ->> 'departmentName'), ''),
          'Chưa xác định đơn vị EPS'
        )
      ) as unit_short_name,
      pg_catalog.count(*) filter (where not material.needs_inspection)::integer as checked_count,
      pg_catalog.count(*) filter (where material.needs_inspection)::integer as needs_inspection_count,
      pg_catalog.count(*)::integer as total_count
    from classified_materials material
    left join public.material_custodians eps_unit
      on eps_unit.source_id = coalesce(
        nullif(material.owner_snapshot ->> 'teamId', ''),
        nullif(material.owner_snapshot ->> 'departmentId', '')
      )
      and eps_unit.source_type = case
        when nullif(material.owner_snapshot ->> 'teamId', '') is not null then 'eps_team'
        when nullif(material.owner_snapshot ->> 'departmentId', '') is not null then 'eps_department'
      end
    where material.owner_snapshot ->> 'kind' = 'eps'
    group by 1, 2
  )$replacement$,
    v_cte_start,
    v_select_start - v_cte_start
  );

  if pg_catalog.strpos(v_definition, v_old_json) = 0 then
    raise exception 'Dashboard EPS unit JSON projection was not found';
  end if;

  v_definition := pg_catalog.replace(v_definition, v_old_json, v_new_json);
  execute v_definition;
end;
$migration$;
