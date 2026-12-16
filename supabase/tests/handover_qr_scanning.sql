-- Run in the isolated EpsQRCode PostgreSQL harness. All fixtures roll back.
begin;

do $test$
declare
  actor uuid;
  other_actor uuid;
  model_id uuid;
  sender uuid;
  receiver uuid;
  mat_sender uuid;
  mat_other uuid;
  mat_inactive uuid;
  handover_id uuid;
  lookup_res jsonb;
  sender_session jsonb;
  receiver_session jsonb;
  session_token text;
  session_id uuid;
  submit_res jsonb;
  poll_res jsonb;
  denied boolean := false;
begin
  select user_role.user_id into strict actor
  from public.user_roles user_role
  join public.roles role on role.id = user_role.role_id
  where role.is_active and role.is_system and role.grant_all_permissions
  limit 1;

  select user_role.user_id into other_actor
  from public.user_roles user_role
  where user_role.user_id <> actor
  limit 1;

  perform set_config('request.jwt.claim.sub', actor::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', actor, 'role', 'authenticated')::text, true);

  update public.role_permissions permission
  set scope = 'all'
  from public.user_roles assignment
  where assignment.user_id = actor and assignment.role_id = permission.role_id
    and permission.permission_code in (
      'materials:material:manage', 'materials:material:view',
      'materials:handover:manage', 'materials:handover:view'
    );

  select id into strict model_id from public.material_models where is_active order by id limit 1;
  select id into strict sender from public.material_custodians where source_type = 'eps_department' and is_active order by id limit 1;
  select id into strict receiver from public.material_custodians where source_type = 'eps_department' and is_active and id <> sender order by id limit 1;

  mat_sender := public.save_material(null, null, jsonb_build_object(
    'code', 'QR-SENDER-' || gen_random_uuid(),
    'modelId', model_id,
    'ownerPartyId', sender,
    'condition', 'good',
    'conditionNote', '',
    'specificationOverrides', '{}'::jsonb
  ));

  mat_other := public.save_material(null, null, jsonb_build_object(
    'code', 'QR-OTHER-' || gen_random_uuid(),
    'modelId', model_id,
    'ownerPartyId', receiver,
    'condition', 'good',
    'conditionNote', '',
    'specificationOverrides', '{}'::jsonb
  ));

  mat_inactive := public.save_material(null, null, jsonb_build_object(
    'code', 'QR-INACTIVE-' || gen_random_uuid(),
    'modelId', model_id,
    'ownerPartyId', sender,
    'condition', 'good',
    'conditionNote', '',
    'specificationOverrides', '{}'::jsonb
  ));
  update public.materials set is_active = false where id = mat_inactive;

  -- 1. Direct lookup accepts matching active material and rejects wrong owner/inactive.
  lookup_res := public.get_handover_scan_material(
    mat_sender,
    jsonb_build_object('ownerPartyId', sender, 'status', 'available', 'isActive', true),
    null
  );
  assert (lookup_res ->> 'accepted')::boolean = true, 'Expected mat_sender to be accepted';
  assert lookup_res -> 'material' ->> 'id' = mat_sender::text, 'Expected material payload';

  lookup_res := public.get_handover_scan_material(
    mat_other,
    jsonb_build_object('ownerPartyId', sender, 'status', 'available', 'isActive', true),
    null
  );
  assert (lookup_res ->> 'accepted')::boolean = false, 'Expected mat_other to be rejected';

  lookup_res := public.get_handover_scan_material(
    mat_inactive,
    jsonb_build_object('ownerPartyId', sender, 'status', 'available', 'isActive', true),
    null
  );
  assert (lookup_res ->> 'accepted')::boolean = false, 'Expected mat_inactive to be rejected';

  -- 2. Remote sender session: create, submit accepted & rejected, poll delta, close.
  sender_session := public.create_handover_qr_scan_session(
    null,
    'sender_add',
    jsonb_build_object(
      'materialFilters', jsonb_build_object('ownerPartyId', sender, 'status', 'available', 'isActive', true)
    )
  );
  session_id := (sender_session ->> 'sessionId')::uuid;
  session_token := sender_session ->> 'token';

  submit_res := public.submit_handover_qr_scan_event(session_token, mat_sender, null);
  assert (submit_res ->> 'accepted')::boolean = true, 'Expected remote sender scan to succeed';

  -- Duplicate scan of the same material in the same session returns duplicate status.
  submit_res := public.submit_handover_qr_scan_event(session_token, mat_sender, null);
  assert (submit_res ->> 'accepted')::boolean = false, 'Expected duplicate scan not to accept again';
  assert submit_res ->> 'status' = 'duplicate', 'Expected duplicate scan status';

  -- Syncing an empty list from desktop clears duplicate state so material can be re-scanned.
  assert public.sync_handover_qr_scan_materials(session_id, '{}'::uuid[]) = true, 'Expected material sync to succeed';
  submit_res := public.submit_handover_qr_scan_event(session_token, mat_sender, null);
  assert (submit_res ->> 'accepted')::boolean = true, 'Expected re-scan after desktop removal to succeed';

  submit_res := public.submit_handover_qr_scan_event(session_token, mat_other, null);
  assert (submit_res ->> 'accepted')::boolean = false, 'Expected remote sender scan of wrong owner to reject';

  poll_res := public.poll_handover_qr_scan_events(session_id, 0);
  assert jsonb_array_length(poll_res -> 'events') = 4, 'Expected 4 polled events';
  assert poll_res -> 'events' -> 0 -> 'material' ->> 'id' = mat_sender::text, 'Expected full material on accepted sender event';

  assert public.close_handover_qr_scan_session(session_id) = true, 'Expected session close to succeed';
  submit_res := public.submit_handover_qr_scan_event(session_token, mat_sender, null);
  assert submit_res ->> 'sessionStatus' = 'closed', 'Expected closed session rejection';

  -- 3. Remote receiver verify session against a saved handover.
  insert into public.material_handovers (
    code,
    type,
    status,
    sender_party_id,
    recipient_party_id,
    sender_party_snapshot,
    recipient_party_snapshot,
    planned_date,
    note,
    created_by
  )
  values (
    'BG-QR-TEST-' || gen_random_uuid(),
    'transfer',
    'pending',
    sender,
    receiver,
    jsonb_build_object('id', sender, 'name', 'Sender Test'),
    jsonb_build_object('id', receiver, 'name', 'Receiver Test'),
    current_date,
    'QR test',
    actor
  )
  returning id into handover_id;

  insert into public.material_handover_items (
    handover_id,
    material_id,
    material_snapshot,
    sender_condition,
    note,
    sort_order
  )
  values (
    handover_id,
    mat_sender,
    public.material_json(mat_sender),
    'good',
    null,
    0
  );

  receiver_session := public.create_handover_qr_scan_session(handover_id, 'receiver_verify', '{}'::jsonb);
  session_token := receiver_session ->> 'token';

  submit_res := public.submit_handover_qr_scan_event(session_token, mat_sender, null);
  assert (submit_res ->> 'accepted')::boolean = true, 'Expected item in handover to verify';

  submit_res := public.submit_handover_qr_scan_event(session_token, mat_other, null);
  assert (submit_res ->> 'accepted')::boolean = false, 'Expected item outside handover to be rejected';

  -- 4. Different user cannot read/submit to another user's session.
  if other_actor is not null then
    perform set_config('request.jwt.claim.sub', other_actor::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', other_actor, 'role', 'authenticated')::text, true);
    begin
      perform public.get_handover_qr_scan_session_by_token(session_token);
    exception when sqlstate '42501' then
      denied := true;
    end;
    assert denied, 'Expected different user to be denied access to scan session';
  end if;
end;
$test$;

rollback;
