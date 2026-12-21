-- Align remote public.save_handover_base with the shared `note` column on
-- public.material_handover_items (replaces stale sender_condition_note reference).

create or replace function public.save_handover_base(p_id uuid, p_values jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_row public.material_handovers%rowtype;
  v_type text := p_values->>'type';
  v_sender uuid := nullif(p_values->>'senderPartyId', '')::uuid;
  v_recipient uuid := nullif(p_values->>'recipientPartyId', '')::uuid;
  v_rep_sender uuid := nullif(p_values->>'senderRepresentativeUserId', '')::uuid;
  v_rep_recipient uuid := nullif(p_values->>'recipientRepresentativeUserId', '')::uuid;
  v_items jsonb := coalesce(p_values->'items', '[]'::jsonb);
  v_files jsonb := coalesce(p_values->'attachmentFileIds', '[]'::jsonb);
  v_item jsonb;
  v_material public.materials%rowtype;
  v_snapshot jsonb;
  v_old_status text;
  v_index integer := 0;
  v_item_note text;
begin
  if auth.uid() is null
    or not public.has_scoped_permission('materials:handover:manage', v_sender)
    or not public.material_can_represent(v_sender) then
    raise exception 'You must manage and represent the sender party' using errcode = '42501';
  end if;
  if v_type not in ('transfer', 'loan', 'return')
    or v_sender is null or v_recipient is null or v_sender = v_recipient then
    raise exception 'Invalid handover parties or type' using errcode = '22023';
  end if;
  if jsonb_typeof(v_items) is distinct from 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'A handover needs at least one material' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(v_items)) <>
    (select count(distinct item.value->>'materialId') from jsonb_array_elements(v_items) item(value)) then
    raise exception 'A material can appear only once in a handover' using errcode = '22023';
  end if;
  if jsonb_typeof(v_files) is distinct from 'array' then
    raise exception 'Attachments must be an array of file IDs' using errcode = '22023';
  end if;
  if v_type = 'loan' and nullif(p_values->>'dueDate', '') is null then
    raise exception 'A due date is required for a loan' using errcode = '22023';
  end if;
  if v_rep_sender is not null and not exists (
    select 1 from public.material_custodians party
    where party.id = v_sender and v_rep_sender in (party.account_user_id, party.representative_user_id)
  ) then
    raise exception 'Sender representative is not assigned to this party' using errcode = '42501';
  end if;
  if v_rep_recipient is not null and not exists (
    select 1 from public.material_custodians party
    where party.id = v_recipient and v_rep_recipient in (party.account_user_id, party.representative_user_id)
  ) then
    raise exception 'Recipient representative is not assigned to this party' using errcode = '42501';
  end if;
  if not exists (select 1 from public.material_custodians party where party.id = v_sender and party.is_active)
    or not exists (select 1 from public.material_custodians party where party.id = v_recipient and party.is_active) then
    raise exception 'Both handover parties must be active' using errcode = '22023';
  end if;

  perform set_config('app.materials_handover_actor_party_id', v_sender::text, true);
  if p_id is null then
    insert into public.material_handovers(
      code, type, sender_party_id, recipient_party_id, status,
      planned_date, due_date, note
    ) values (
      'BG-' || to_char(current_date, 'YYYYMMDD') || '-' || nextval('public.material_handover_code_seq')::text,
      v_type, v_sender, v_recipient, 'draft',
      nullif(p_values->>'plannedDate', '')::date,
      nullif(p_values->>'dueDate', '')::date,
      nullif(btrim(p_values->>'note'), '')
    ) returning id into v_id;
  else
    select * into v_row from public.material_handovers where id = p_id for update;
    if not found then raise exception 'Handover not found' using errcode = 'P0002'; end if;
    if v_row.mode <> 'standard' or v_row.status <> 'draft' then
      raise exception 'Only standard draft handovers can be edited here' using errcode = '55000';
    end if;
    if (p_values->>'expectedVersion')::integer is distinct from v_row.version then
      raise exception 'Handover changed; reload before saving' using errcode = '40001';
    end if;
    if not public.has_scoped_permission('materials:handover:manage', v_row.sender_party_id)
      or not public.material_can_represent(v_row.sender_party_id) then
      raise exception 'You must manage and represent the current sender party' using errcode = '42501';
    end if;
    v_old_status := v_row.status;
    v_id := p_id;
    update public.material_handovers set
      type = v_type,
      sender_party_id = v_sender,
      recipient_party_id = v_recipient,
      sender_representative_user_id = v_rep_sender,
      recipient_representative_user_id = v_rep_recipient,
      planned_date = nullif(p_values->>'plannedDate', '')::date,
      due_date = nullif(p_values->>'dueDate', '')::date,
      note = nullif(btrim(p_values->>'note'), ''),
      version = version + 1
    where id = v_id;
  end if;

  update public.material_handovers handover set
    sender_representative_snapshot = case when v_rep_sender is null then null else (
      select jsonb_build_object('userId', profile.id, 'displayName',
        coalesce(nullif(btrim(profile.display_name), ''),
          nullif(btrim(concat_ws(' ', profile.first_name, profile.last_name)), '')))
      from public.user_profiles profile where profile.id = v_rep_sender
    ) end,
    recipient_representative_snapshot = case when v_rep_recipient is null then null else (
      select jsonb_build_object('userId', profile.id, 'displayName',
        coalesce(nullif(btrim(profile.display_name), ''),
          nullif(btrim(concat_ws(' ', profile.first_name, profile.last_name)), '')))
      from public.user_profiles profile where profile.id = v_rep_recipient
    ) end,
    sender_party_snapshot = public.material_party_json(v_sender),
    recipient_party_snapshot = public.material_party_json(v_recipient)
  where handover.id = v_id;

  if exists (select 1 from jsonb_array_elements(v_files) file
      where jsonb_typeof(file.value) is distinct from 'string') then
    raise exception 'Attachment IDs must be strings' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(v_files) file(value)
    where not exists (select 1 from public.files item
      where item.id = file.value::uuid and item.status = 'active' and item.deleted_at is null)
  ) then
    raise exception 'Every attachment must reference an active workspace file' using errcode = '22023';
  end if;
  update public.material_handovers handover set attachments = coalesce((
    select jsonb_agg(jsonb_build_object(
      'fileId', file.id, 'fileName', file.file_name,
      'mimeType', file.mime_type, 'sizeBytes', file.size_bytes
    ) order by selected.ordinality)
    from jsonb_array_elements_text(v_files) with ordinality selected(value, ordinality)
    join public.files file on file.id = selected.value::uuid
  ), '[]'::jsonb) where handover.id = v_id;

  perform set_config('app.materials_handover_transition', 'true', true);
  for v_material in
    select material.* from public.materials material
    where material.reserved_handover_id = v_id
      or material.id in (
        select (item.value->>'materialId')::uuid from jsonb_array_elements(v_items) item(value)
      )
    order by material.id for update
  loop
    null;
  end loop;
  for v_item in select value from jsonb_array_elements(v_items) loop
    if nullif(v_item->>'materialId', '') is null then
      raise exception 'Each line needs a material ID' using errcode = '22023';
    end if;
    select * into v_material from public.materials where id = (v_item->>'materialId')::uuid;
    if not found then raise exception 'A selected material no longer exists' using errcode = 'P0002'; end if;
    if v_material.reserved_handover_id is not null and v_material.reserved_handover_id <> v_id then
      raise exception 'A selected material is reserved by another open handover' using errcode = '55000';
    end if;
    v_item_note := coalesce(nullif(btrim(v_item->>'note'), ''), nullif(btrim(v_item->>'conditionNote'), ''));
    if v_item->>'condition' not in ('good', 'damaged')
      or ((v_item->>'condition') = 'damaged' and v_item_note is null) then
      raise exception 'Material condition is invalid or damage note is missing' using errcode = '22023';
    end if;
    if v_type in ('transfer', 'loan') then
      if v_material.owner_party_id <> v_sender or v_material.status <> 'available' then
        raise exception 'Transfer and loan require an available material owned by the sender' using errcode = '55000';
      end if;
    elsif v_material.status <> 'loaned'
      or v_material.borrower_party_id <> v_sender
      or v_material.owner_party_id <> v_recipient then
      raise exception 'Return must come from the current borrower to the owner' using errcode = '55000';
    end if;
    v_snapshot := public.material_json(v_material.id);
    insert into public.material_handover_items(
      handover_id, material_id, material_snapshot, sender_condition, note, sort_order
    ) values (
      v_id, v_material.id, v_snapshot, v_item->>'condition', v_item_note, v_index
    ) on conflict (handover_id, material_id) do update set
      material_snapshot = excluded.material_snapshot,
      sender_condition = excluded.sender_condition,
      note = excluded.note,
      sort_order = excluded.sort_order;
    update public.materials set reserved_handover_id = v_id,
      reservation_status = 'draft' where id = v_material.id;
    v_index := v_index + 1;
  end loop;
  delete from public.material_handover_items item
  where item.handover_id = v_id and not exists (
    select 1 from jsonb_array_elements(v_items) selected
    where (selected.value->>'materialId')::uuid = item.material_id
  );
  update public.materials material set reserved_handover_id = null, reservation_status = null
  where material.reserved_handover_id = v_id and not exists (
    select 1 from jsonb_array_elements(v_items) selected
    where (selected.value->>'materialId')::uuid = material.id
  );
  if p_id is null then
    insert into public.material_handover_history(
      handover_id, actor_user_id, action, to_status, note
    ) values (v_id, auth.uid(), 'created', 'draft', nullif(btrim(p_values->>'note'), ''));
  else
    insert into public.material_handover_history(
      handover_id, actor_user_id, action, from_status, to_status, note
    ) values (v_id, auth.uid(), 'updated', v_old_status, 'draft', nullif(btrim(p_values->>'note'), ''));
  end if;
  return v_id;
end;
$$;

revoke all on function public.save_handover_base(uuid, jsonb) from public, anon, authenticated;

notify pgrst, 'reload schema';
