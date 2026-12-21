-- Restore non-grouped public.save_handover matching the remote schema
-- (20261215020307_grouped_handover_and_onward_drafts is not applied on remote,
-- so public.material_handover_items has no sender_group_id/receiver_group_id columns).

create or replace function public.save_handover(p_id uuid, p_values jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender_kind text := coalesce(p_values->>'senderPartyKind', 'eps');
  v_recipient_kind text := coalesce(p_values->>'recipientPartyKind', 'eps');
  v_sender uuid := case when v_sender_kind = 'other' then null
    else nullif(p_values->>'senderPartyId', '')::uuid end;
  v_recipient uuid := case when v_recipient_kind = 'other' then null
    else nullif(p_values->>'recipientPartyId', '')::uuid end;
  v_sender_scope uuid := nullif(p_values->>'senderPartyScopePartyId', '')::uuid;
  v_recipient_scope uuid := nullif(p_values->>'recipientPartyScopePartyId', '')::uuid;
  v_sender_access uuid;
  v_temp_sender uuid;
  v_temp_recipient uuid;
  v_sender_snapshot jsonb;
  v_recipient_snapshot jsonb;
  v_reverse_id uuid := nullif(p_values->>'reverseFromHandoverId', '')::uuid;
  v_reverse public.material_handovers%rowtype;
  v_values jsonb;
  v_id uuid;
  v_item jsonb;
  v_material public.materials%rowtype;
  v_type text := p_values->>'type';
begin
  if v_sender_kind not in ('eps', 'external', 'warehouse', 'other')
    or v_recipient_kind not in ('eps', 'external', 'warehouse', 'other') then
    raise exception 'Invalid handover party kind' using errcode = '22023';
  end if;
  if v_sender_kind <> 'other' and v_recipient_kind <> 'other' then
    return public.save_handover_party_snapshot_base(p_id, p_values);
  end if;
  if auth.uid() is null or not public.has_permission('materials:handover:manage') then
    raise exception 'Permission denied to manage handovers' using errcode = '42501';
  end if;
  if v_type not in ('transfer', 'loan', 'return') then
    raise exception 'Invalid handover type' using errcode = '22023';
  end if;
  if nullif(btrim(p_values->>'senderPartyName'), '') is null
    or nullif(btrim(p_values->>'recipientPartyName'), '') is null then
    raise exception 'Both handover party names are required' using errcode = '22023';
  end if;
  if coalesce(p_values->>'senderPartyEmail', '') <> ''
    and p_values->>'senderPartyEmail' !~* '^\S+@\S+\.\S+$' then
    raise exception 'Sender email is invalid' using errcode = '22023';
  end if;
  if coalesce(p_values->>'recipientPartyEmail', '') <> ''
    and p_values->>'recipientPartyEmail' !~* '^\S+@\S+\.\S+$' then
    raise exception 'Recipient email is invalid' using errcode = '22023';
  end if;

  if v_sender_kind = 'other' then
    if v_sender_scope is null then
      select party.id into v_sender_scope
      from public.material_custodians party
      where party.is_active and not party.is_handover_custom
        and public.has_scoped_permission('materials:handover:manage', party.id)
        and public.material_can_represent(party.id)
      order by case party.type when 'department' then 0 when 'team' then 1 else 2 end,
        lower(party.name) collate "vi-x-icu", party.id limit 1;
    end if;
    if v_sender_scope is null or not exists (
      select 1 from public.material_custodians party
      where party.id = v_sender_scope and party.is_active and not party.is_handover_custom
        and public.has_scoped_permission('materials:handover:manage', party.id)
        and public.material_can_represent(party.id)
    ) then
      raise exception 'Select a represented permission scope for the Other sender' using errcode = '42501';
    end if;
  elsif v_sender is null or not exists (
    select 1 from public.material_custodians party
    where party.id = v_sender and party.is_active and not party.is_handover_custom
      and ((v_sender_kind = 'external' and party.type = 'external')
        or (v_sender_kind = 'warehouse' and party.type = 'warehouse')
        or (v_sender_kind = 'eps' and party.type in ('department', 'team', 'person')))
  ) then
    raise exception 'Select a valid sender from the selected catalog' using errcode = '22023';
  end if;
  v_sender_access := coalesce(v_sender, v_sender_scope);
  if not public.has_scoped_permission('materials:handover:manage', v_sender_access)
    or not public.material_can_represent(v_sender_access) then
    raise exception 'You must manage and represent the sender party' using errcode = '42501';
  end if;

  if v_recipient_kind = 'other' then
    v_recipient_scope := v_sender_access;
    if v_recipient_scope is null or not exists (
      select 1 from public.material_custodians party
      where party.id = v_recipient_scope and party.is_active and not party.is_handover_custom
    ) then
      raise exception 'The Other recipient permission scope is unavailable' using errcode = '22023';
    end if;
  elsif v_recipient is null or not exists (
    select 1 from public.material_custodians party
    where party.id = v_recipient and party.is_active and not party.is_handover_custom
      and ((v_recipient_kind = 'external' and party.type = 'external')
        or (v_recipient_kind = 'warehouse' and party.type = 'warehouse')
        or (v_recipient_kind = 'eps' and party.type in ('department', 'team', 'person')))
  ) then
    raise exception 'Select a valid recipient from the selected catalog' using errcode = '22023';
  end if;

  v_sender_snapshot := private.handover_snapshot_for_party(
    v_sender, v_sender_kind, p_values->>'senderPartyCode', p_values->>'senderPartyName',
    p_values->>'senderRepresentativeName', p_values->>'senderPartyPhone',
    p_values->>'senderPartyEmail', v_sender_scope
  );
  v_recipient_snapshot := private.handover_snapshot_for_party(
    v_recipient, v_recipient_kind, p_values->>'recipientPartyCode', p_values->>'recipientPartyName',
    p_values->>'recipientRepresentativeName', p_values->>'recipientPartyPhone',
    p_values->>'recipientPartyEmail', v_recipient_scope
  );
  if v_sender is not null and v_sender = v_recipient then
    raise exception 'Sender and recipient must be different parties' using errcode = '22023';
  end if;
  if v_sender_kind = 'other' and v_recipient_kind = 'other'
    and private.matches_manual_party(v_sender_snapshot, v_recipient_snapshot) then
    raise exception 'Sender and recipient must be different parties' using errcode = '22023';
  end if;

  v_temp_sender := coalesce(v_sender, v_sender_scope);
  v_temp_recipient := coalesce(v_recipient, v_recipient_scope);
  if v_temp_sender = v_temp_recipient then
    select party.id into v_temp_recipient
    from public.material_custodians party
    where party.is_active and not party.is_handover_custom and party.id <> v_temp_sender
    order by lower(party.name) collate "vi-x-icu", party.id limit 1;
  end if;
  if v_temp_sender is null or v_temp_recipient is null or v_temp_sender = v_temp_recipient then
    raise exception 'Could not resolve operational handover scope' using errcode = '22023';
  end if;

  if v_reverse_id is not null then
    select * into v_reverse from public.material_handovers
    where id = v_reverse_id for share;
    if not found or v_reverse.status <> 'completed'
      or v_reverse.mode <> 'standard' or v_reverse.type not in ('transfer', 'loan') then
      raise exception 'Only a completed transfer or loan can be reversed' using errcode = '55000';
    end if;
    if (v_sender is not null and v_sender <> v_reverse.recipient_party_id)
      or (v_sender is null and not private.matches_manual_party(
        v_sender_snapshot, v_reverse.recipient_party_snapshot))
      or (v_recipient is not null and v_recipient <> v_reverse.sender_party_id)
      or (v_recipient is null and not private.matches_manual_party(
        v_recipient_snapshot, v_reverse.sender_party_snapshot))
      or (v_type is distinct from case when v_reverse.type = 'loan' then 'return' else 'transfer' end) then
      raise exception 'Reverse handover parties or type do not match the source' using errcode = '22023';
    end if;
    if jsonb_array_length(coalesce(p_values->'items', '[]'::jsonb)) <>
      (select count(*) from public.material_handover_items where handover_id = v_reverse_id)
      or exists (select 1 from public.material_handover_items source_item
        where source_item.handover_id = v_reverse_id and not exists (
          select 1 from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb)) selected
          where (selected.value->>'materialId')::uuid = source_item.material_id
        )) then
      raise exception 'Reverse handover must include all source materials' using errcode = '22023';
    end if;
  end if;

  perform set_config('app.materials_temp_party_mapping', 'true', true);
  perform set_config('app.materials_handover_actor_party_id', v_sender_access::text, true);
  perform set_config('app.materials_handover_transition', 'true', true);
  perform 1 from public.materials material
  where material.reserved_handover_id = p_id
    or material.id in (select (selected.value->>'materialId')::uuid
      from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb)) selected)
  order by material.id for update;

  for v_item in select value from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb)) loop
    select * into v_material from public.materials
    where id = (v_item->>'materialId')::uuid;
    if not found then raise exception 'A selected material no longer exists' using errcode = 'P0002'; end if;
    if v_type in ('transfer', 'loan') then
      if v_sender is not null then
        if v_material.owner_party_id is distinct from v_sender then
          raise exception 'Transfer and loan require material owned by the sender' using errcode = '55000';
        end if;
      elsif v_material.owner_party_id is not null
        or not private.matches_manual_party(v_material.owner_snapshot, v_sender_snapshot) then
        raise exception 'The entered Other sender does not match the material owner snapshot' using errcode = '55000';
      end if;
      if v_material.status <> 'available' then
        raise exception 'Transfer and loan require an available material' using errcode = '55000';
      end if;
      if v_sender is null then
        update public.materials set owner_party_id = v_temp_sender where id = v_material.id;
      end if;
    else
      if v_sender is not null then
        if v_material.borrower_party_id is distinct from v_sender then
          raise exception 'Return must come from the current borrower' using errcode = '55000';
        end if;
      elsif v_material.borrower_party_id is not null
        or not private.matches_manual_party(v_material.borrower_snapshot, v_sender_snapshot) then
        raise exception 'The entered Other sender does not match the current borrower snapshot' using errcode = '55000';
      end if;
      if v_recipient is not null then
        if v_material.owner_party_id is distinct from v_recipient then
          raise exception 'Return must be made to the current owner' using errcode = '55000';
        end if;
      elsif v_material.owner_party_id is not null
        or not private.matches_manual_party(v_material.owner_snapshot, v_recipient_snapshot) then
        raise exception 'The entered Other recipient does not match the current owner snapshot' using errcode = '55000';
      end if;
      if v_material.status <> 'loaned' then
        raise exception 'Only loaned materials can be returned' using errcode = '55000';
      end if;
      if v_recipient is null or v_temp_recipient is distinct from v_recipient then
        update public.materials set owner_party_id = v_temp_recipient where id = v_material.id;
      end if;
      if v_sender is null or v_temp_sender is distinct from v_sender then
        update public.materials set borrower_party_id = v_temp_sender where id = v_material.id;
      end if;
    end if;
  end loop;

  if p_id is not null then
    update public.material_handovers set sender_party_id = v_temp_sender,
      recipient_party_id = v_temp_recipient where id = p_id;
  end if;
  v_values := p_values || jsonb_build_object(
    'senderPartyId', v_temp_sender,
    'recipientPartyId', v_temp_recipient,
    'senderRepresentativeUserId', case when v_sender_kind = 'other' then ''
      else coalesce(p_values->>'senderRepresentativeUserId', '') end,
    'recipientRepresentativeUserId', case when v_recipient_kind = 'other' then ''
      else coalesce(p_values->>'recipientRepresentativeUserId', '') end
  );
  v_id := public.save_handover_base(p_id, v_values);

  if v_type in ('transfer', 'loan') and v_sender_kind = 'other' then
    update public.materials set owner_party_id = null
    where reserved_handover_id = v_id;
  elsif v_type = 'return' then
    update public.materials material set
      owner_party_id = v_recipient,
      borrower_party_id = v_sender
    where material.reserved_handover_id = v_id;
  end if;
  update public.material_handover_items item
  set material_snapshot = public.material_json(item.material_id)
  where item.handover_id = v_id;

  perform set_config('app.materials_temp_party_mapping', 'false', true);
  update public.material_handovers handover set
    sender_party_id = v_sender,
    recipient_party_id = v_recipient,
    sender_party_snapshot = v_sender_snapshot,
    recipient_party_snapshot = v_recipient_snapshot,
    sender_representative_user_id = case when v_sender_kind = 'other' then null
      else nullif(p_values->>'senderRepresentativeUserId', '')::uuid end,
    recipient_representative_user_id = case when v_recipient_kind = 'other' then null
      else nullif(p_values->>'recipientRepresentativeUserId', '')::uuid end,
    sender_representative_snapshot = case
      when nullif(btrim(p_values->>'senderRepresentativeName'), '') is null then null
      else jsonb_build_object('userId', case when v_sender_kind = 'other' then null
        else nullif(p_values->>'senderRepresentativeUserId', '')::uuid end,
        'displayName', btrim(p_values->>'senderRepresentativeName')) end,
    recipient_representative_snapshot = case
      when nullif(btrim(p_values->>'recipientRepresentativeName'), '') is null then null
      else jsonb_build_object('userId', case when v_recipient_kind = 'other' then null
        else nullif(p_values->>'recipientRepresentativeUserId', '')::uuid end,
        'displayName', btrim(p_values->>'recipientRepresentativeName')) end
  where handover.id = v_id;
  if v_reverse_id is not null then
    update public.material_handovers set reverses_handover_id = v_reverse_id where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.save_handover(uuid, jsonb) from public, anon;
grant execute on function public.save_handover(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
