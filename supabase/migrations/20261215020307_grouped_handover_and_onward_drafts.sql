-- Persist sender and receiver grouping on each item. Groups are presentation
-- metadata; custody and authorization remain governed by the handover RPCs.
alter table public.material_handover_items
  add column sender_group_id uuid,
  add column receiver_group_id uuid,
  add column onward_recipient_party_id uuid references public.material_custodians(id) on delete restrict;

-- Existing items are grouped by their stored model identity within each
-- handover. Fall back to a snapshot model ID, then a unique group for unknown
-- legacy models so no row is lost or merged accidentally.
with item_models as (
  select item.id, item.handover_id,
    coalesce(nullif(item.material_snapshot#>>'{modelSnapshot,id}', '')::uuid, material.model_id) as model_id
  from public.material_handover_items item
  left join public.materials material on material.id = item.material_id
), model_groups as (
  select handover_id, model_id, gen_random_uuid() as group_id
  from (select distinct handover_id, model_id from item_models) models
)
update public.material_handover_items item
set sender_group_id = groups.group_id,
    receiver_group_id = groups.group_id
from item_models models
join model_groups groups using (handover_id, model_id)
where item.id = models.id and models.model_id is not null;

with missing_groups as (
  select id, gen_random_uuid() as group_id
  from public.material_handover_items where sender_group_id is null
)
update public.material_handover_items item
set sender_group_id = missing.group_id, receiver_group_id = missing.group_id
from missing_groups missing where item.id = missing.id;

alter table public.material_handover_items
  alter column sender_group_id set not null,
  alter column sender_group_id set default gen_random_uuid(),
  alter column receiver_group_id set not null,
  alter column receiver_group_id set default gen_random_uuid();

alter table public.material_handovers
  add column origin_handover_id uuid references public.material_handovers(id) on delete restrict;

create index material_handover_items_sender_group_idx
  on public.material_handover_items(handover_id, sender_group_id, sort_order, id);
create index material_handover_items_receiver_group_idx
  on public.material_handover_items(handover_id, receiver_group_id, sort_order, id);
create unique index material_handovers_origin_recipient_uq
  on public.material_handovers(origin_handover_id, recipient_party_id)
  where origin_handover_id is not null;

-- Idempotency record is deliberately private and has no API grants. A root
-- handover lock serializes confirmation retries before this row is consulted.
create table private.handover_confirmation_distributions (
  handover_id uuid primary key references public.material_handovers(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  expected_version integer not null,
  request_payload jsonb not null check (jsonb_typeof(request_payload) = 'object'),
  response_payload jsonb not null check (jsonb_typeof(response_payload) = 'object'),
  created_at timestamptz not null default timezone('utc', now())
);
alter table private.handover_confirmation_distributions enable row level security;
revoke all on private.handover_confirmation_distributions from public, anon, authenticated;

-- Save RPCs have several historical layers for party snapshots. Keep that
-- authorization and validation chain intact, then apply group IDs to the rows
-- written by the existing RPC.
alter function public.save_handover(uuid, jsonb)
  rename to save_handover_grouping_base;
revoke all on function public.save_handover_grouping_base(uuid, jsonb)
  from public, anon, authenticated;

-- The historical base RPC still referenced the condition-note columns that
-- were replaced by the shared `note` column. Keep its validations and locks,
-- but write to the current schema while retaining input note fields.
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

create function public.save_handover(p_id uuid, p_values jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_groups jsonb;
  saved_id uuid;
  previous_actor text := current_setting('app.materials_handover_actor_party_id', true);
  previous_transition text := current_setting('app.materials_handover_transition', true);
  previous_temp_mapping text := current_setting('app.materials_temp_party_mapping', true);
begin
  if jsonb_typeof(coalesce(p_values->'items', '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Handover items must be an array' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(item.value->>'materialId',
      to_jsonb(nullif(item.value->>'groupId', '')::uuid)), '{}'::jsonb)
  into item_groups
  from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb)) item(value)
  where nullif(item.value->>'groupId', '') is not null;
  saved_id := public.save_handover_grouping_base(p_id, p_values);
  update public.material_handover_items item
  set sender_group_id = (groups.value #>> '{}')::uuid,
      receiver_group_id = (groups.value #>> '{}')::uuid
  from jsonb_each(item_groups) groups(key, value)
  where item.handover_id = saved_id and item.material_id = groups.key::uuid;
  update public.material_handover_items item
  set sort_order = (selected.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb))
      with ordinality selected(value, ordinality)
  where item.handover_id = saved_id
    and item.material_id = (selected.value->>'materialId')::uuid;
  update public.material_handover_items item
  set receiver_group_id = sender_group_id
  where item.handover_id = saved_id
    and exists (select 1 from public.material_handovers handover
      where handover.id = saved_id and handover.status = 'draft');
  if exists (
    select 1 from public.material_handover_items item
    join public.materials material on material.id = item.material_id
    where item.handover_id = saved_id
    group by item.sender_group_id
    having count(distinct material.model_id) > 1
  ) then
    raise exception 'A sender group can contain materials from only one model' using errcode = '22023';
  end if;
  perform set_config('app.materials_handover_actor_party_id', coalesce(previous_actor, ''), true);
  perform set_config('app.materials_handover_transition', coalesce(previous_transition, ''), true);
  perform set_config('app.materials_temp_party_mapping', coalesce(previous_temp_mapping, ''), true);
  return saved_id;
end;
$$;
revoke all on function public.save_handover(uuid, jsonb) from public, anon;
grant execute on function public.save_handover(uuid, jsonb) to authenticated;

-- Warehouse allocation/request and pending-edit paths use a separate save RPC.
-- Preserve its receipt and actor checks, applying grouping after the checked
-- save so both ordinary saves and save_open_handover_edit retain the IDs.
alter function public.save_warehouse_handover(uuid, jsonb)
  rename to save_warehouse_handover_grouping_base;
revoke all on function public.save_warehouse_handover_grouping_base(uuid, jsonb)
  from public, anon, authenticated;

create function public.save_warehouse_handover(p_id uuid, p_values jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_groups jsonb;
  saved_id uuid;
  previous_transition text := current_setting('app.materials_warehouse_transition', true);
  previous_transition_party text := current_setting('app.materials_warehouse_transition_party_id', true);
begin
  if jsonb_typeof(coalesce(p_values->'items', '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Handover items must be an array' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(item.value->>'materialId',
      to_jsonb(nullif(item.value->>'groupId', '')::uuid)), '{}'::jsonb)
  into item_groups
  from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb)) item(value)
  where nullif(item.value->>'groupId', '') is not null;
  saved_id := public.save_warehouse_handover_grouping_base(p_id, p_values);
  update public.material_handover_items item
  set sender_group_id = (groups.value #>> '{}')::uuid,
      receiver_group_id = (groups.value #>> '{}')::uuid
  from jsonb_each(item_groups) groups(key, value)
  where item.handover_id = saved_id and item.material_id = groups.key::uuid;
  update public.material_handover_items item
  set sort_order = (selected.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(p_values->'items', '[]'::jsonb))
      with ordinality selected(value, ordinality)
  where item.handover_id = saved_id
    and item.material_id = (selected.value->>'materialId')::uuid;
  update public.material_handover_items item
  set receiver_group_id = sender_group_id
  where item.handover_id = saved_id
    and exists (select 1 from public.material_handovers handover
      where handover.id = saved_id and handover.status = 'draft');
  if exists (
    select 1 from public.material_handover_items item
    join public.materials material on material.id = item.material_id
    where item.handover_id = saved_id
    group by item.sender_group_id
    having count(distinct material.model_id) > 1
  ) then
    raise exception 'A sender group can contain materials from only one model' using errcode = '22023';
  end if;
  perform set_config('app.materials_warehouse_transition', coalesce(previous_transition, ''), true);
  perform set_config('app.materials_warehouse_transition_party_id', coalesce(previous_transition_party, ''), true);
  return saved_id;
end;
$$;
revoke all on function public.save_warehouse_handover(uuid, jsonb) from public, anon;
grant execute on function public.save_warehouse_handover(uuid, jsonb) to authenticated;

create or replace function public.handover_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', h.id, 'code', h.code, 'type', h.type, 'mode', h.mode,
    'receiptId', h.receipt_id, 'originHandoverId', h.origin_handover_id,
    'status', h.status,
    'senderParty', h.sender_party_snapshot, 'recipientParty', h.recipient_party_snapshot,
    'senderRepresentative', h.sender_representative_snapshot,
    'recipientRepresentative', h.recipient_representative_snapshot,
    'plannedDate', h.planned_date, 'dueDate', h.due_date, 'note', h.note,
    'version', h.version, 'createdBy', h.created_by, 'confirmedBy', h.confirmed_by,
    'createdAt', h.created_at, 'completedAt', h.completed_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', item.id, 'materialId', item.material_id,
        'materialCode', item.material_snapshot->>'code',
        'materialName', coalesce(nullif(item.material_snapshot->>'nameOverride', ''), item.material_snapshot#>>'{modelSnapshot,name}'),
        'modelId', coalesce(nullif(item.material_snapshot#>>'{modelSnapshot,id}', '')::uuid, material.model_id),
        'modelCode', item.material_snapshot#>>'{modelSnapshot,code}',
        'modelName', item.material_snapshot#>>'{modelSnapshot,name}',
        'serialNumber', item.material_snapshot->>'serialNumber',
        'condition', coalesce(item.receiver_condition, item.sender_condition),
        'conditionNote', item.note,
        'note', item.note, 'senderCondition', item.sender_condition,
        'senderConditionNote', item.sender_note,
        'receiverOutcome', item.receiver_outcome,
        'senderGroupId', item.sender_group_id,
        'receiverGroupId', item.receiver_group_id,
        'onwardRecipientPartyId', item.onward_recipient_party_id,
        'onwardRecipientPartyName', recipient.name
      ) order by item.sort_order, item.id)
      from public.material_handover_items item
      join public.materials material on material.id = item.material_id
      left join public.material_custodians recipient on recipient.id = item.onward_recipient_party_id
      where item.handover_id = h.id
    ), '[]'::jsonb),
    'attachments', h.attachments
  )
  from public.material_handovers h where h.id = p_id
$$;
revoke all on function public.handover_json(uuid) from public, anon, authenticated;

create or replace function public.get_handover(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  document jsonb;
  items jsonb;
  onward_handovers jsonb;
begin
  if auth.uid() is null or not public.can_view_handover(p_id) then
    raise exception 'Permission denied to view handover' using errcode = '42501';
  end if;
  document := private.scoped_handover_json(p_id);
  select coalesce(jsonb_agg(entry.value || jsonb_build_object('senderNote', item.sender_note)
      order by entry.position), '[]'::jsonb)
  into items
  from jsonb_array_elements(document->'items') with ordinality entry(value, position)
  join public.material_handover_items item
    on item.handover_id = p_id and item.id = (entry.value->>'id')::uuid;
  document := jsonb_set(document, '{items}', items);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', child.id, 'code', child.code, 'status', child.status,
    'recipientPartyId', child.recipient_party_id,
    'recipientPartyName', child.recipient_party_snapshot->>'name'
  ) order by child.created_at, child.id), '[]'::jsonb)
  into onward_handovers
  from public.material_handovers child
  where child.origin_handover_id = p_id and public.can_view_handover(child.id);
  return jsonb_set(document, '{onwardHandovers}', onward_handovers, true);
end;
$$;
revoke all on function public.get_handover(uuid) from public, anon;
grant execute on function public.get_handover(uuid) to authenticated;

create function public.confirm_handover_with_distribution(
  p_id uuid,
  p_expected_version integer,
  p_note text,
  p_item_results jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  handover public.material_handovers%rowtype;
  previous private.handover_confirmation_distributions%rowtype;
  result jsonb;
  child_items jsonb;
  item_result jsonb;
  item_row record;
  child_id uuid;
  recipient uuid;
  receipt_id uuid;
  recipients uuid[] := '{}'::uuid[];
  conditions jsonb := '[]'::jsonb;
  request_payload jsonb;
  item_count integer;
  previous_actor text := current_setting('app.materials_handover_actor_party_id', true);
  previous_transition text := current_setting('app.materials_handover_transition', true);
  previous_warehouse_transition text := current_setting('app.materials_warehouse_transition', true);
  previous_warehouse_party text := current_setting('app.materials_warehouse_transition_party_id', true);
  previous_temp_mapping text := current_setting('app.materials_temp_party_mapping', true);
begin
  if auth.uid() is null or not public.has_permission('materials:handover:manage') then
    raise exception 'Permission denied to manage handovers' using errcode = '42501';
  end if;
  select handover_row.receipt_id into receipt_id
  from public.material_handovers handover_row where handover_row.id = p_id;
  if receipt_id is not null then
    perform 1 from public.material_receipts receipt where receipt.id = receipt_id for update;
  end if;
  select * into handover from public.material_handovers where id = p_id for update;
  if not found then raise exception 'Handover not found' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_item_results) is distinct from 'array' then
    raise exception 'Item results must be an array' using errcode = '22023';
  end if;
  request_payload := jsonb_build_object('note', nullif(btrim(p_note), ''), 'items', p_item_results);

  select * into previous from private.handover_confirmation_distributions
  where handover_id = p_id;
  if found then
    if handover.status = 'completed' and previous.actor_user_id = auth.uid()
      and previous.expected_version = p_expected_version
      and previous.request_payload = request_payload then
      return previous.response_payload;
    end if;
    raise exception 'Handover was already confirmed with different content' using errcode = '40001';
  elsif handover.status = 'completed' then
    raise exception 'Completed handover has no saved distribution result' using errcode = '40001';
  end if;

  select count(*) into item_count
  from public.material_handover_items item where item.handover_id = p_id;
  if jsonb_array_length(p_item_results) <> item_count
    or (select count(distinct entry.value->>'materialId')
      from jsonb_array_elements(p_item_results) entry(value)) <> jsonb_array_length(p_item_results)
    or exists (
      select 1 from jsonb_array_elements(p_item_results) entry(value)
      where nullif(entry.value->>'materialId', '') is null
        or nullif(entry.value->>'groupId', '') is null
        or not exists (select 1 from public.material_handover_items item
          where item.handover_id = p_id and item.material_id = (entry.value->>'materialId')::uuid)
    ) then
    raise exception 'Provide exactly one group and result for every handover material' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_item_results) entry(value)
    where jsonb_typeof(entry.value) is distinct from 'object'
      or entry.value->>'condition' is null
      or entry.value->>'condition' not in ('good', 'damaged')
      or coalesce(entry.value->>'outcome', 'received') not in ('received', 'not_received')
      or (entry.value->>'condition' = 'damaged'
        and coalesce(entry.value->>'outcome', 'received') = 'received'
        and nullif(btrim(entry.value->>'note'), '') is null)
  ) then
    raise exception 'A material condition or outcome is invalid' using errcode = '22023';
  end if;

  if handover.mode = 'standard' then
    if exists (select 1 from jsonb_array_elements(p_item_results) entry(value)
      where coalesce(entry.value->>'outcome', 'received') <> 'received') then
      raise exception 'Standard handovers only support received outcomes' using errcode = '22023';
    end if;
    if handover.type = 'loan' and exists (select 1 from jsonb_array_elements(p_item_results) entry(value)
      where nullif(entry.value->>'onwardRecipientPartyId', '') is not null) then
      raise exception 'Loan handovers cannot be distributed onward' using errcode = '22023';
    end if;
  elsif handover.mode in ('warehouse_allocation', 'warehouse_request') then
    null;
  else
    raise exception 'This handover mode cannot use distribution confirmation' using errcode = '22023';
  end if;

  if exists (
    select 1 from (
      select entry.value->>'groupId' as group_id
      from jsonb_array_elements(p_item_results) entry(value)
      join public.material_handover_items item
        on item.handover_id = p_id and item.material_id = (entry.value->>'materialId')::uuid
      join public.materials material on material.id = item.material_id
      group by entry.value->>'groupId'
      having count(distinct case when coalesce(entry.value->>'outcome', 'received') = 'received'
          then coalesce(nullif(entry.value->>'onwardRecipientPartyId', ''), handover.recipient_party_id::text)
        end) > 1
        or count(distinct material.model_id) > 1
    ) groups
  ) then
    raise exception 'Each receiver group must contain one model and one recipient' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct nullif(
        nullif(entry.value->>'onwardRecipientPartyId', '')::uuid,
        handover.recipient_party_id))
      filter (where coalesce(entry.value->>'outcome', 'received') = 'received'
        and nullif(entry.value->>'onwardRecipientPartyId', '') is not null
        and nullif(entry.value->>'onwardRecipientPartyId', '')::uuid is distinct from handover.recipient_party_id), '{}'::uuid[])
  into recipients
  from jsonb_array_elements(p_item_results) entry(value);
  select coalesce(jsonb_agg(jsonb_build_object(
      'materialId', entry.value->>'materialId', 'condition', entry.value->>'condition',
      'note', entry.value->>'note') order by item.sort_order, item.id), '[]'::jsonb)
  into conditions
  from jsonb_array_elements(p_item_results) entry(value)
  join public.material_handover_items item
    on item.handover_id = p_id and item.material_id = (entry.value->>'materialId')::uuid;

  if handover.mode = 'standard' then
    perform public.act_on_handover(p_id, 'confirm', p_expected_version, p_note, conditions);
    update public.material_handover_items item set
      receiver_outcome = 'received',
      receiver_group_id = (entry.value->>'groupId')::uuid,
      onward_recipient_party_id = nullif(
        nullif(entry.value->>'onwardRecipientPartyId', '')::uuid, handover.recipient_party_id)
    from jsonb_array_elements(p_item_results) entry(value)
    where item.handover_id = p_id and item.material_id = (entry.value->>'materialId')::uuid;
  else
    perform public.act_on_warehouse_handover(p_id, 'confirm', p_expected_version, p_note, p_item_results);
    update public.material_handover_items item set
      receiver_group_id = (entry.value->>'groupId')::uuid,
      onward_recipient_party_id = case
        when coalesce(entry.value->>'outcome', 'received') = 'received'
          then nullif(nullif(entry.value->>'onwardRecipientPartyId', '')::uuid, handover.recipient_party_id)
        else null end
    from jsonb_array_elements(p_item_results) entry(value)
    where item.handover_id = p_id and item.material_id = (entry.value->>'materialId')::uuid;
  end if;

  foreach recipient in array recipients loop
    select coalesce(jsonb_agg(jsonb_build_object(
      'materialId', item.material_id,
      'groupId', item.receiver_group_id,
      'condition', item.receiver_condition,
      'note', item.note
    ) order by item.sort_order, item.id), '[]'::jsonb)
    into child_items
    from public.material_handover_items item
    where item.handover_id = p_id and item.receiver_outcome = 'received'
      and item.onward_recipient_party_id = recipient;
    if jsonb_array_length(coalesce(child_items, '[]'::jsonb)) = 0 then continue; end if;
    child_id := public.save_handover(null, jsonb_build_object(
      'type', 'transfer',
      'senderPartyId', handover.recipient_party_id,
      'senderPartyKind', case handover.recipient_party_snapshot->>'type'
        when 'external' then 'external' when 'warehouse' then 'warehouse'
        when 'other' then 'other' else 'eps' end,
      'senderPartyName', handover.recipient_party_snapshot->>'name',
      'senderPartyCode', handover.recipient_party_snapshot->>'code',
      'senderPartyScopePartyId', coalesce(
        handover.recipient_party_snapshot->>'scopePartyId',
        handover.recipient_party_snapshot->>'handoverScopePartyId'
      ),
      'senderPartyPhone', handover.recipient_party_snapshot->>'phone',
      'senderPartyEmail', handover.recipient_party_snapshot->>'email',
      'senderRepresentativeUserId', handover.recipient_representative_user_id,
      'senderRepresentativeName', handover.recipient_representative_snapshot->>'displayName',
      'recipientPartyId', recipient,
      'recipientPartyKind', (select case party.type
        when 'external' then 'external' when 'warehouse' then 'warehouse'
        when 'other' then 'other' else 'eps' end
        from public.material_custodians party where party.id = recipient),
      'recipientPartyName', (select party.name from public.material_custodians party where party.id = recipient),
      'plannedDate', current_date,
      'items', child_items,
      'attachmentFileIds', '[]'::jsonb
    ));
    update public.material_handovers set origin_handover_id = p_id where id = child_id;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', child.id, 'code', child.code, 'status', child.status,
    'recipientPartyId', child.recipient_party_id,
    'recipientPartyName', child.recipient_party_snapshot->>'name'
  ) order by child.created_at, child.id), '[]'::jsonb)
  into result
  from public.material_handovers child where child.origin_handover_id = p_id;
  result := jsonb_build_object('handoverId', p_id, 'onwardHandovers', result);
  insert into private.handover_confirmation_distributions(
    handover_id, actor_user_id, expected_version, request_payload, response_payload
  ) values (p_id, auth.uid(), p_expected_version, request_payload, result);
  perform set_config('app.materials_handover_actor_party_id', coalesce(previous_actor, ''), true);
  perform set_config('app.materials_handover_transition', coalesce(previous_transition, ''), true);
  perform set_config('app.materials_warehouse_transition', coalesce(previous_warehouse_transition, ''), true);
  perform set_config('app.materials_warehouse_transition_party_id', coalesce(previous_warehouse_party, ''), true);
  perform set_config('app.materials_temp_party_mapping', coalesce(previous_temp_mapping, ''), true);
  return result;
end;
$$;
revoke all on function public.confirm_handover_with_distribution(uuid, integer, text, jsonb)
  from public, anon;
grant execute on function public.confirm_handover_with_distribution(uuid, integer, text, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
