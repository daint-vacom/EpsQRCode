alter table public.material_safety_inspection_type_configs
  add column if not exists is_overridden boolean;

update public.material_safety_inspection_type_configs config
set is_overridden = (
  config.name_override is not null
  or config.checklist is not null
  or config.interval_value is not null
  or config.interval_unit is not null
  or config.enabled is not null
);

alter table public.material_safety_inspection_type_configs
  alter column is_overridden set default true,
  alter column is_overridden set not null;

create or replace function private.sync_material_safety_inspection_type_config_override_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_overridden := (
    new.name_override is not null
    or new.checklist is not null
    or new.interval_value is not null
    or new.interval_unit is not null
    or new.enabled is not null
  );
  return new;
end;
$$;
revoke all on function private.sync_material_safety_inspection_type_config_override_flag()
  from public, anon, authenticated;

drop trigger if exists sync_material_safety_inspection_type_config_override_flag
  on public.material_safety_inspection_type_configs;
create trigger sync_material_safety_inspection_type_config_override_flag
before insert or update of name_override, checklist, interval_value, interval_unit, enabled
on public.material_safety_inspection_type_configs
for each row execute function private.sync_material_safety_inspection_type_config_override_flag();
