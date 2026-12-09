do $migration$
declare
  v_definition text := pg_catalog.pg_get_functiondef(
    'public.get_material_dashboard_summary(date)'::pg_catalog.regprocedure
  );
  v_old_visible_material_fields text := $old_visible_material_fields$
      material.created_at,
      material.owner_snapshot
    from public.materials material
$old_visible_material_fields$;
  v_new_visible_material_fields text := $new_visible_material_fields$
      material.created_at,
      material.owner_party_id,
      material.owner_snapshot
    from public.materials material
$new_visible_material_fields$;
  v_old_unit_join text := $old_unit_join$
    left join public.material_custodians eps_unit
      on eps_unit.source_id = coalesce(
        nullif(material.owner_snapshot ->> 'teamId', ''),
        nullif(material.owner_snapshot ->> 'departmentId', '')
      )
      and eps_unit.source_type = case
        when nullif(material.owner_snapshot ->> 'teamId', '') is not null then 'eps_team'
        when nullif(material.owner_snapshot ->> 'departmentId', '') is not null then 'eps_department'
      end
$old_unit_join$;
  v_new_unit_join text := $new_unit_join$
    left join public.material_custodians eps_unit
      on eps_unit.id = coalesce(
        material.owner_party_id,
        nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid
      )
      and eps_unit.source_type in ('eps_department', 'eps_team')
$new_unit_join$;
begin
  if pg_catalog.strpos(v_definition, v_old_visible_material_fields) = 0 then
    raise exception 'Dashboard visible-material fields were not found';
  end if;
  v_definition := pg_catalog.replace(
    v_definition,
    v_old_visible_material_fields,
    v_new_visible_material_fields
  );

  if pg_catalog.strpos(v_definition, v_old_unit_join) = 0 then
    raise exception 'Dashboard EPS unit join was not found';
  end if;
  v_definition := pg_catalog.replace(v_definition, v_old_unit_join, v_new_unit_join);

  execute v_definition;
end;
$migration$;
