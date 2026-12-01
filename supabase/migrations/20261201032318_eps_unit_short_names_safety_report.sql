-- EPS short names fetched from the dev departments and teams endpoints on 2026-12-01.
alter table public.material_custodians
  add column if not exists short_name text;

with eps_short_names(source_type, source_id, short_name) as (
  values
  ('eps_department', 'ccafa80a-e1c5-4f51-9657-0687020cb140', 'P.KD'),
  ('eps_department', 'da35e95f-8854-43f8-be59-200a4309268e', 'P.KH-VT'),
  ('eps_department', '7df5b38a-9b3f-4711-9b1c-227921531b39', 'PXSCĐ-MD'),
  ('eps_department', 'dc4f18c3-d44b-4bb4-bd56-6d72b8ef836b', 'PXSCC-MD'),
  ('eps_department', 'acde23d7-ddfa-492e-a592-755ba43d85c8', 'PXSCC-PM'),
  ('eps_department', '7a263b98-ece2-43e1-9d16-7a5a7e3cbc45', 'P.KT-AT'),
  ('eps_department', '8ffa0e3c-14d6-4151-988c-878d7eb87b3b', 'P.KT-ÐG'),
  ('eps_department', '77a4b784-0c2b-4fb0-b451-a3d04b3b62ff', 'P.TC-KT'),
  ('eps_department', '9bcba2c0-2058-4d92-a63b-bc1b5178a1e4', 'PXSCC-VT'),
  ('eps_department', '5007bcd7-98e5-4b9a-8775-d19af5e0e2a5', 'PXSCĐ-VT'),
  ('eps_department', 'dee68390-db0a-4200-8148-e344464956f0', 'PX GC-PH'),
  ('eps_department', '23cef76d-761b-48e8-9016-e61d670fef8f', 'BLĐ'),
  ('eps_department', '3cb63570-7368-40c6-baa9-f60426636d49', 'PXSCĐ-PM'),
  ('eps_department', '1da97a49-f5ba-4419-b05c-fa047a958f5b', 'P.HC-LĐ'),
  ('eps_team', '48011b8d-67ea-469a-a430-0139a776f3b6', 'Tổ HSE'),
  ('eps_team', '54a99ba3-3484-4977-af46-050bfebb0f7f', 'Tổ KH-KT'),
  ('eps_team', '6948d29f-474b-4f8d-9595-0520abd97ed2', 'Tổ VT'),
  ('eps_team', '3e384d11-3058-4701-85e1-0c76d0e4145c', 'Tổ KH-VT-VP'),
  ('eps_team', '453e662b-c2c9-4b20-81b5-104453bcbf04', 'Tổ PC-TC-CB'),
  ('eps_team', '32553a51-e128-40b0-8db8-17b2f2dc2817', 'Tổ SCĐ'),
  ('eps_team', '75fe4697-11d2-450e-884a-1f599476f6f9', 'Tổ TNĐ'),
  ('eps_team', '07909153-cdb9-4faa-9281-211fc47aeebb', 'Tổ SC NL'),
  ('eps_team', '6dcba758-0430-47ea-929d-22b40c74cd01', 'Tổ TNĐ'),
  ('eps_team', '4207c883-be48-4fc2-a617-23e336ce7460', 'Tổ KT-ĐG-VT'),
  ('eps_team', '9e392591-e854-4022-a421-261af5647f63', 'Tổ SC Tuabin'),
  ('eps_team', '37821f5a-da3c-402b-8a88-277de06e449c', null),
  ('eps_team', 'db611448-adbf-403e-90e6-30d0f3df9279', 'Tổ VT-TS'),
  ('eps_team', 'ab576cc5-d808-4e9e-a191-34ac4bc785a8', 'Tổ SCTX'),
  ('eps_team', '1ed15e6b-320c-4888-a96e-361d6ee31bed', 'Tổ TT'),
  ('eps_team', 'fee0c2bf-868d-4d6a-b413-38eb5897053a', 'Tổ KH-KT'),
  ('eps_team', 'b90bb259-e6b4-4f98-9936-41056012546a', 'Tổ SC Bơm van - GC-PH'),
  ('eps_team', 'b5c47803-12c5-423c-9924-43906c04b278', 'LĐP'),
  ('eps_team', 'be364812-24ec-45e6-b582-468f3b0fdecd', 'LĐPX'),
  ('eps_team', 'bcd327c7-b43e-4e53-9fbd-48e0fd4ab0f5', 'Tổ SC BV'),
  ('eps_team', '3096c20d-689a-4609-a20d-4d4facd0fc7b', 'Tổ KT Điện-I&C'),
  ('eps_team', 'a843aa0d-bf1e-458b-96e9-542eafc037be', 'LĐPX'),
  ('eps_team', 'b7b5cc8b-ca8d-401a-a297-54bcffc9f0f3', 'LĐP'),
  ('eps_team', 'bd6007a9-9fe0-44ee-a516-5753bb90ffc5', 'Tổ SCTX'),
  ('eps_team', '3ef558a1-0237-4e61-829f-58098b393d20', 'Tổ SC Tuabin PM21&PM4'),
  ('eps_team', 'cfc1d6eb-0c24-4493-a35f-5ac183949830', 'Ban LĐ'),
  ('eps_team', '5d9d8db7-d4ce-46f3-9939-5ef0d7408e7f', 'Tổ ĐT-XD'),
  ('eps_team', 'ae2f9d07-10de-46dc-8c9b-62b09fd2025f', 'Tổ H-PP'),
  ('eps_team', 'b43c790d-f28f-4e56-98f6-646b8776a5bc', 'LĐPX'),
  ('eps_team', '45966a9a-33bb-418d-b5c9-6f868c4d45da', 'Tổ SC NL'),
  ('eps_team', '68ff8682-4905-4040-bb20-74ffa642c1d7', 'Tổ Hàn - SCLH'),
  ('eps_team', '0cc16ce2-6890-4b03-b31b-75f09b2299a3', 'Tổ CNTT'),
  ('eps_team', '26e6ef04-7592-499a-821b-79160e2faa0d', 'Tổ HĐ ngoại'),
  ('eps_team', 'eaa7a322-933d-4d9f-a1ed-7b845d596d1d', 'Tổ DT'),
  ('eps_team', '0168120b-3c97-4ded-8bd2-7edaa9d5fb6b', 'Tổ SC TX'),
  ('eps_team', 'd7b2b312-30c5-45e8-b328-7ef691e24721', 'LĐP'),
  ('eps_team', '2fa21395-7306-492c-9994-7ff35e8dba2d', 'Tổ KH-KT'),
  ('eps_team', 'c9e49e36-ce3c-4e9a-b394-8140f0af67dd', 'Tổ CBĐ'),
  ('eps_team', '1e7f1e70-2a6f-4bb5-95f9-83336cc037fa', 'Tổ ĐT-HĐ'),
  ('eps_team', '8d9df783-f40c-4bda-b4d6-87e4410ca68b', 'Tổ KH-KT'),
  ('eps_team', 'f317d961-e468-44fe-a6a8-88c694c4780e', 'Tổ KN'),
  ('eps_team', 'e4864721-1b3e-4460-a5fd-8a77f54ffcf0', 'Tổ PTTT'),
  ('eps_team', '24c3502f-fcb4-4047-983c-8ae61419ba98', 'Tổ KT-ĐGVT'),
  ('eps_team', '0dd54fa9-883d-4fb3-ae7b-8b74f7c4f004', 'Tổ SC Hàn - Lò hơi'),
  ('eps_team', '6c083188-508d-4c4c-b046-8cf05c90e102', 'Tổ KT-ĐG-VT'),
  ('eps_team', '2d4ef02b-66a2-4eec-ae8e-910c52bdd5e7', 'LĐP'),
  ('eps_team', 'cee2f234-d805-4155-8daa-9863a1150b1f', 'Tổ TT'),
  ('eps_team', '5d9b7d92-1c58-4208-aa5f-9f3deedaae77', 'LĐP'),
  ('eps_team', '09013d4d-c019-4ca9-b03e-a463c7e4560e', 'LĐP'),
  ('eps_team', 'a1c7ada9-ad67-4936-bebb-a4c0b9e78417', 'Tổ ĐT'),
  ('eps_team', 'ad1fa5a8-2cb2-4585-b642-a94381d9f6e7', 'Tổ Kế hoạch - Kỹ thuật - Văn phòng'),
  ('eps_team', '20670454-0a7d-4a0e-93dc-b2fb43b74e5a', 'Tổ KH-KT'),
  ('eps_team', 'ac2bafac-107b-48ae-9dec-b43ac2fb8a0a', 'Tổ SCĐ'),
  ('eps_team', '78fcfcd8-5c15-4f04-aa3d-b4cbe33a0045', 'Tổ KT Cơ-Nhiệt'),
  ('eps_team', '314002c3-a96b-4a70-956b-b58f53c001f0', 'Tổ SC BV-MN'),
  ('eps_team', '3ed1571a-27cc-4758-be6e-ba27f6b4674e', 'Tổ KH-KT'),
  ('eps_team', '662227b6-dfe5-46e4-b613-bc4692fa81d3', 'Tổ SCTX'),
  ('eps_team', '9288d804-77aa-400c-9e7a-bf603a561d7f', 'Tổ LĐ-TL-CĐ'),
  ('eps_team', 'fd2ce4f1-1053-4fb1-bc81-c0d734b140c9', 'Tổ SCĐ'),
  ('eps_team', '93638260-6d34-4b3f-a557-c407aed31c1f', 'Tổ SC tuabin PM1'),
  ('eps_team', '7a500958-58b7-486c-98a6-c4708b7d5e55', 'Tổ KT-ĐG-VT'),
  ('eps_team', 'ca4876a5-f521-4e3e-b6bf-c8d5e689510e', 'Tổ CX'),
  ('eps_team', '0edac97c-a53b-4770-9335-c90b3356b255', 'Tổ PT-CĐ-ĐG'),
  ('eps_team', '40a3b2c3-1a16-42b7-8553-c9688720e1b5', 'LĐPX'),
  ('eps_team', '9d5d9fc4-4354-4a65-b963-cb1548a054b9', 'Tổ TNĐ'),
  ('eps_team', 'f5ab9ce3-c4c6-4fa7-aaa3-cf7d3f3bfd8f', 'LĐ PX'),
  ('eps_team', 'dfed4da7-c91f-413d-9f1c-d069d3d73fca', 'Tổ VT-TS'),
  ('eps_team', '25efa61b-de5e-4dac-b542-d22856b6be03', 'Tổ KN'),
  ('eps_team', 'a092eefd-a0e9-4454-9261-d23286fb5fbe', 'Tổ NC&PTCN'),
  ('eps_team', 'c673b419-7584-4c9d-8176-d6ce9d90539e', 'Tổ KH-KT'),
  ('eps_team', '4df035d9-e943-40bf-a44a-d86a6d3fdfde', 'Tổ HC'),
  ('eps_team', '5d3ec602-eba7-46bd-93b6-da11797bb759', 'Tổ SC Tuabin'),
  ('eps_team', '4d380d47-0e24-416d-b997-db02e2cb5cf8', 'LĐPX'),
  ('eps_team', '965fc639-4099-470d-b078-e136ef5560a3', 'Tổ SC Tuabin'),
  ('eps_team', 'f48888b2-6887-4753-afc7-e1bdef5d914b', 'Tổ SC Hàn Lò hơi'),
  ('eps_team', 'b31060d9-226f-457e-b5ac-ebf1f01fa6d3', 'Tổ SCTX'),
  ('eps_team', '743fcf19-622a-4481-9838-ec288fdf8b2b', 'LĐPX'),
  ('eps_team', 'd45aeb2b-2673-43ec-915e-ed49aa9be4ae', 'Tổ KH'),
  ('eps_team', 'e1de2f08-7141-4625-a5d6-edc051793349', 'Tổ KH-KT'),
  ('eps_team', '8d68f5b7-1953-484f-bc53-f3accd0c9a29', 'Tổ KN'),
  ('eps_team', '01c1e9cf-4331-48f8-832a-fda47f9873a6', 'Tổ GC-PH')
)
update public.material_custodians unit
set short_name = eps_short_names.short_name
from eps_short_names
where unit.source_type = eps_short_names.source_type
  and unit.source_id = eps_short_names.source_id
  and unit.short_name is distinct from eps_short_names.short_name;

create or replace function public.get_material_safety_inspection_report(
  p_start_date date,
  p_end_date date,
  p_group_id uuid default null,
  p_model_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_group_ids uuid[];
  v_model_group_id uuid;
  v_result jsonb;
begin
  if (select auth.uid()) is null
    or not public.has_permission('materials:material:view') then
    raise exception 'Permission denied to view material safety inspection reports'
      using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null
    or p_start_date > p_end_date
    or p_end_date >= date '9999-12-31' then
    raise exception 'Invalid safety inspection report date range'
      using errcode = '22023';
  end if;

  if p_group_id is not null then
    if not exists (
      select 1 from public.material_groups group_row
      where group_row.id = p_group_id
    ) then
      raise exception 'Material group not found' using errcode = '22023';
    end if;

    with recursive group_scope(id) as (
      select p_group_id
      union
      select child.id
      from public.material_groups child
      join group_scope parent on child.parent_id = parent.id
    )
    select pg_catalog.array_agg(group_scope.id)
    into v_group_ids
    from group_scope;
  end if;

  if p_model_id is not null then
    select model.group_id into v_model_group_id
    from public.material_models model
    where model.id = p_model_id;

    if not found
      or (v_group_ids is not null and not (v_model_group_id = any(v_group_ids))) then
      raise exception 'Material model is outside the selected group'
        using errcode = '22023';
    end if;
  end if;

  with visibility_context as materialized (
    select * from private.current_material_visibility_context()
  ), visible_materials as materialized (
    select
      material.id,
      material.model_id,
      case when material.status = 'loaned'
        then coalesce(material.borrower_party_id,
          nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid)
        else coalesce(material.owner_party_id,
          nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid)
      end as unit_id
    from public.materials material
    cross join visibility_context visibility
    where (
      visibility.can_view_all
      or coalesce(
        material.owner_party_id,
        nullif(material.owner_snapshot ->> 'scopePartyId', '')::uuid
      ) = any(visibility.visible_party_ids)
      or (
        material.status = 'loaned'
        and coalesce(
          material.borrower_party_id,
          nullif(material.borrower_snapshot ->> 'scopePartyId', '')::uuid
        ) = any(visibility.visible_party_ids)
      )
    )
  ), report_models as materialized (
    select
      group_row.id as group_id,
      group_row.code as group_code,
      group_row.name as group_name,
      model.id as model_id,
      model.code as model_code,
      model.name as model_name,
      model.unit as model_unit
    from public.material_models model
    join public.material_groups group_row on group_row.id = model.group_id
    where model.is_active
      and (v_group_ids is null or model.group_id = any(v_group_ids))
      and (p_model_id is null or model.id = p_model_id)
  ), report_units as materialized (
    select
      unit.id as unit_id,
      unit.code as unit_code,
      unit.name as unit_name,
      unit.short_name as unit_short_name,
      unit.source_type as unit_source_type
    from public.material_custodians unit
    cross join visibility_context visibility
    where unit.is_active
      and unit.source_type in ('eps_department', 'eps_team')
      and (
        visibility.can_view_all
        or unit.id = any(visibility.visible_party_ids)
      )
    union
    select
      unit.id as unit_id,
      unit.code as unit_code,
      unit.name as unit_name,
      unit.short_name as unit_short_name,
      unit.source_type as unit_source_type
    from visible_materials material
    join public.material_custodians unit on unit.id = material.unit_id
    where unit.is_active
      and unit.source_type in ('eps_department', 'eps_team')
  ), inspection_counts as (
    select
      model.group_id,
      model.group_code,
      model.group_name,
      model.model_id,
      model.model_code,
      model.model_name,
      model.model_unit,
      unit.unit_id,
      unit.unit_code,
      unit.unit_name,
      unit.unit_short_name,
      unit.unit_source_type,
      pg_catalog.count(distinct material.id)::integer as material_count
    from public.material_safety_inspections inspection
    join visible_materials material on material.id = inspection.material_id
    join report_models model on model.model_id = material.model_id
    join report_units unit on unit.unit_id = material.unit_id
    where inspection.status = 'completed'
      and inspection.inspected_at >=
        (p_start_date::timestamp at time zone 'Asia/Ho_Chi_Minh')
      and inspection.inspected_at <
        ((p_end_date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
    group by
      model.group_id,
      model.group_code,
      model.group_name,
      model.model_id,
      model.model_code,
      model.model_name,
      model.model_unit,
      unit.unit_id,
      unit.unit_code,
      unit.unit_name,
      unit.unit_short_name,
      unit.unit_source_type
  )
  select pg_catalog.jsonb_build_object(
    'items', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'groupId', group_id,
            'groupCode', group_code,
            'groupName', group_name,
            'modelId', model_id,
            'modelCode', model_code,
            'modelName', model_name,
            'modelUnit', model_unit,
            'unitId', unit_id,
            'unitCode', unit_code,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'unitSourceType', unit_source_type,
            'materialCount', material_count
          ) order by
            lower(group_name) collate "vi-x-icu",
            lower(model_name) collate "vi-x-icu",
            case unit_source_type when 'eps_department' then 0 else 1 end,
            lower(unit_name) collate "vi-x-icu",
            unit_id
        )
        from inspection_counts
      ),
      '[]'::jsonb
    ),
    'models', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'groupId', group_id,
            'groupCode', group_code,
            'groupName', group_name,
            'modelId', model_id,
            'modelCode', model_code,
            'modelName', model_name,
            'modelUnit', model_unit
          ) order by
            lower(group_name) collate "vi-x-icu",
            lower(model_name) collate "vi-x-icu",
            model_id
        )
        from report_models
        where exists (
          select 1
          from inspection_counts report_count
          where report_count.model_id = report_models.model_id
            and report_count.material_count > 0
        )
      ),
      '[]'::jsonb
    ),
    'units', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'unitId', unit_id,
            'unitCode', unit_code,
            'unitName', unit_name,
            'unitShortName', unit_short_name,
            'unitSourceType', unit_source_type
          ) order by
            case unit_source_type when 'eps_department' then 0 else 1 end,
            lower(unit_name) collate "vi-x-icu",
            unit_id
        )
        from report_units
      ),
      '[]'::jsonb
    ),
    'totalMaterials', coalesce(
      (select pg_catalog.sum(material_count) from inspection_counts),
      0
    )::integer
  )
  into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_material_safety_inspection_report(
  date, date, uuid, uuid
) from public, anon;
grant execute on function public.get_material_safety_inspection_report(
  date, date, uuid, uuid
) to authenticated;
