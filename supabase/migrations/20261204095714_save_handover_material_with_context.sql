create or replace function public.save_handover_material_with_safety_inspection_type_configs(
  p_handover_id uuid,
  p_id uuid,
  p_expected_version integer,
  p_values jsonb,
  p_public_display_settings jsonb,
  p_public_specification_settings jsonb,
  p_linked_codes jsonb,
  p_inspection_configs jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handover public.material_handovers%rowtype;
  v_material public.materials%rowtype;
  v_saved_id uuid;
begin
  if auth.uid() is null
    or not public.has_permission('materials:handover:manage')
    or not public.has_permission('materials:material:manage') then
    raise exception 'Permission denied to edit a handover material'
      using errcode = '42501';
  end if;
  if p_handover_id is null or p_id is null then
    raise exception 'An existing handover and material are required'
      using errcode = '22023';
  end if;

  select * into v_handover
  from public.material_handovers
  where id = p_handover_id
  for update;
  if not found then
    raise exception 'Handover not found' using errcode = 'P0002';
  end if;
  if v_handover.status not in ('draft', 'pending') then
    raise exception 'Only an open handover can be edited' using errcode = '55000';
  end if;
  if not (
    public.has_scoped_permission('materials:handover:manage', v_handover.sender_party_id)
    or public.has_scoped_permission('materials:handover:manage', v_handover.recipient_party_id)
  ) then
    raise exception 'Handover is outside the permitted management scope'
      using errcode = '42501';
  end if;

  select * into v_material
  from public.materials
  where id = p_id
  for update;
  if not found then
    raise exception 'Material not found' using errcode = 'P0002';
  end if;
  if v_material.reserved_handover_id is distinct from p_handover_id
    or not exists (
      select 1 from public.material_handover_items item
      where item.handover_id = p_handover_id
        and item.material_id = p_id
    ) then
    raise exception 'Material is not part of this open handover'
      using errcode = '42501';
  end if;
  if not public.material_can_represent(v_material.owner_party_id) then
    raise exception 'You must represent the material owner party'
      using errcode = '42501';
  end if;
  if v_material.borrower_party_id is not null
    or v_material.active_loan_handover_id is not null then
    raise exception 'A material in an active loan cannot be edited'
      using errcode = '55000';
  end if;

  -- Reuse the canonical material save path while holding both parent rows.
  -- The reservation is restored before this transaction returns.
  update public.materials
  set reserved_handover_id = null,
      reservation_status = null
  where id = p_id;

  v_saved_id := public.save_material_with_safety_inspection_type_configs(
    p_id,
    p_expected_version,
    p_values,
    p_public_display_settings,
    p_public_specification_settings,
    p_linked_codes,
    p_inspection_configs
  );

  update public.materials
  set reserved_handover_id = v_material.reserved_handover_id,
      reservation_status = v_material.reservation_status
  where id = v_saved_id;

  return v_saved_id;
end;
$$;

revoke all on function public.save_handover_material_with_safety_inspection_type_configs(
  uuid, uuid, integer, jsonb, jsonb, jsonb, jsonb, jsonb
) from public, anon;
grant execute on function public.save_handover_material_with_safety_inspection_type_configs(
  uuid, uuid, integer, jsonb, jsonb, jsonb, jsonb, jsonb
) to authenticated;

notify pgrst, 'reload schema';
