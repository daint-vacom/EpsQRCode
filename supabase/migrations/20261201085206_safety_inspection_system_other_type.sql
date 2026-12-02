-- Keep one protected catch-all inspection type for legacy templates.
alter table public.material_safety_inspection_types
  add column is_system boolean not null default false;

create unique index material_safety_inspection_types_one_system_type_idx
  on public.material_safety_inspection_types (is_system)
  where is_system;

alter table public.material_safety_inspection_templates
  drop constraint material_safety_inspection_templates_complete_unless_legacy;

do $$
declare
  other_type_id uuid;
begin
  insert into public.material_safety_inspection_types (name, is_system)
  values ('Khác', true)
  returning id into other_type_id;

  update public.material_safety_inspection_templates
  set inspection_type_id = other_type_id,
      is_legacy_incomplete = interval_value is null or interval_unit is null
  where inspection_type_id is null;
end;
$$;

alter table public.material_safety_inspection_templates
  alter column inspection_type_id set not null,
  add constraint material_safety_inspection_templates_complete_unless_legacy
    check (
      inspection_type_id is not null
      and (
        (
          is_legacy_incomplete
          and interval_value is null
          and interval_unit is null
        )
        or (
          not is_legacy_incomplete
          and interval_value is not null
          and interval_unit is not null
        )
      )
    );

create or replace function private.guard_safety_inspection_system_type()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_system then
      raise exception 'System inspection types cannot be deleted'
        using errcode = '55000';
    end if;
    return old;
  end if;

  if new.is_system is distinct from old.is_system then
    raise exception 'Inspection type system status cannot be changed'
      using errcode = '55000';
  end if;

  if old.is_system
     and (to_jsonb(new) - 'updated_at') is distinct from
         (to_jsonb(old) - 'updated_at') then
    raise exception 'System inspection types cannot be changed'
      using errcode = '55000';
  end if;

  return new;
end;
$$;

create trigger material_safety_inspection_types_guard_system
before update or delete on public.material_safety_inspection_types
for each row execute function private.guard_safety_inspection_system_type();
