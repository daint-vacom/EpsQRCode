create or replace function private.generate_material_code_from_model()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_model_code text;
  v_material_code_prefix text;
  v_sequence bigint;
  v_code text;
begin
  if new.code is not null and pg_catalog.length(pg_catalog.btrim(new.code)) > 0 then
    return new;
  end if;

  select pg_catalog.btrim(model.code)
  into v_model_code
  from public.material_models model
  where model.id = new.model_id;

  if v_model_code is null then
    raise exception 'Material model not found' using errcode = 'P0002';
  end if;

  v_material_code_prefix := case
    when pg_catalog.upper(pg_catalog.left(v_model_code, 4)) = 'MVT-'
      then 'VT-' || pg_catalog.substr(v_model_code, 5)
    else v_model_code
  end;

  insert into private.material_code_generation_counters (model_id, last_value)
  values (new.model_id, 0)
  on conflict (model_id) do nothing;

  loop
    update private.material_code_generation_counters as counter
    set last_value = counter.last_value + 1,
        updated_at = pg_catalog.timezone('utc', pg_catalog.now())
    where counter.model_id = new.model_id
    returning last_value into v_sequence;

    v_code := v_material_code_prefix || '-' ||
      pg_catalog.lpad(v_sequence::text, greatest(3, pg_catalog.length(v_sequence::text)), '0');

    exit when not exists (
      select 1
      from public.materials material
      where pg_catalog.lower(pg_catalog.btrim(material.code)) =
        pg_catalog.lower(pg_catalog.btrim(v_code))
    ) and not exists (
      select 1
      from private.material_receipt_import_reserved_codes reserved
      where pg_catalog.lower(pg_catalog.btrim(reserved.code)) =
        pg_catalog.lower(pg_catalog.btrim(v_code))
    );
  end loop;

  new.code := v_code;
  return new;
end;
$$;

revoke all on function private.generate_material_code_from_model()
  from public, anon, authenticated;

do $$
declare
  v_actor_id uuid;
begin
  select assignment.user_id
  into v_actor_id
  from public.user_roles assignment
  join public.roles role on role.id = assignment.role_id
  where role.is_active and role.is_system and role.grant_all_permissions
  order by assignment.user_id
  limit 1;

  if v_actor_id is null then
    raise exception 'A system administrator is required to record the material code changes';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', v_actor_id::text, true);
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object('sub', v_actor_id, 'role', 'authenticated')::text,
    true
  );
  perform pg_catalog.set_config('app.materials_temp_party_mapping', 'true', true);

  perform 1
  from public.materials material
  where pg_catalog.btrim(material.code) ~* '^MVT-'
  order by material.id
  for update;

  if exists (
    select 1
    from (
      select case
        when pg_catalog.btrim(material.code) ~* '^MVT-'
          then 'VT-' || pg_catalog.substr(pg_catalog.btrim(material.code), 5)
        else pg_catalog.btrim(material.code)
      end as code
      from public.materials material
    ) projected
    group by pg_catalog.lower(projected.code)
    having count(*) > 1
  ) then
    raise exception 'Renaming material codes to the VT prefix would create duplicate codes';
  end if;

  create temporary table material_code_prefix_renames (
    id uuid primary key,
    before_state jsonb not null
  ) on commit drop;

  insert into material_code_prefix_renames (id, before_state)
  select material.id, public.material_json(material.id)
  from public.materials material
  where pg_catalog.btrim(material.code) ~* '^MVT-';

  update public.materials material
  set code = 'VT-' || pg_catalog.substr(pg_catalog.btrim(material.code), 5),
      version = material.version + 1,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  where pg_catalog.btrim(material.code) ~* '^MVT-';

  insert into public.material_history (
    material_id, actor_user_id, action, note, from_state, to_state
  )
  select renamed.id, v_actor_id, 'updated',
    'Đổi tiền tố mã vật tư từ MVT sang VT.',
    renamed.before_state,
    public.material_json(renamed.id)
  from material_code_prefix_renames renamed;
end;
$$;
