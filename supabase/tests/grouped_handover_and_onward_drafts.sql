-- Run in the isolated EpsQRCode PostgreSQL harness. All fixtures roll back.
begin;

do $test$
declare
  actor uuid;
  model_id uuid;
  sender uuid;
  receiver uuid;
  recipient uuid;
  recipient_name text;
  materials uuid[] := '{}'::uuid[];
  rollback_materials uuid[] := '{}'::uuid[];
  root_handover_id uuid;
  child_id uuid;
  document jsonb;
  results jsonb;
  response jsonb;
  repeated_response jsonb;
  invalid_handover_id uuid;
  invalid_results jsonb;
  warehouse_id uuid;
  warehouse_role_id uuid;
  warehouse_handover_id uuid;
  warehouse_materials uuid[] := '{}'::uuid[];
  warehouse_document jsonb;
  warehouse_results jsonb;
  warehouse_group_received uuid := gen_random_uuid();
  warehouse_group_rejected uuid := gen_random_uuid();
  keep_group uuid := gen_random_uuid();
  onward_group_one uuid := gen_random_uuid();
  onward_group_two uuid := gen_random_uuid();
  rejected boolean := false;
  history_count bigint;
  index integer;
begin
  select user_role.user_id into strict actor
  from public.user_roles user_role
  join public.roles role on role.id = user_role.role_id
  where role.is_active and role.is_system and role.grant_all_permissions
  limit 1;
  perform set_config('request.jwt.claim.sub', actor::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', actor, 'role', 'authenticated')::text, true);
  update public.user_profiles set account_type = null, eps_employee_id = null
  where eps_employee_id = 'EPS-MOCK-E001' and id <> actor;
  insert into public.user_profiles(id, status, account_type, eps_employee_id)
  values (actor, 'active', 'eps', 'EPS-MOCK-E001')
  on conflict (id) do update set status = 'active', account_type = 'eps',
    eps_employee_id = 'EPS-MOCK-E001', external_organization_id = null;
  update public.role_permissions permission
  set scope = 'all'
  from public.user_roles assignment
  where assignment.user_id = actor and assignment.role_id = permission.role_id
    and permission.permission_code in (
      'materials:material:manage', 'materials:material:view',
      'materials:handover:manage', 'materials:handover:view'
    );
  select id into strict model_id from public.material_models where is_active order by id limit 1;
  select id into strict sender from public.material_custodians
  where source_type = 'eps_department' and is_active order by id limit 1;
  select id into strict receiver from public.material_custodians
  where source_type = 'eps_department' and is_active and id <> sender order by id limit 1;
  select id, name into strict recipient, recipient_name from public.material_custodians
  where source_type = 'eps_department' and is_active and id not in (sender, receiver) order by id limit 1;

  for index in 1..5 loop
    materials := array_append(materials, public.save_material(null, null, jsonb_build_object(
      'code', 'GROUPED-MATERIAL-' || gen_random_uuid(), 'modelId', model_id,
      'ownerPartyId', sender, 'condition', 'good', 'conditionNote', '',
      'specificationOverrides', '{}'::jsonb
    )));
  end loop;
  for index in 1..2 loop
    rollback_materials := array_append(rollback_materials, public.save_material(null, null, jsonb_build_object(
      'code', 'GROUPED-ROLLBACK-' || gen_random_uuid(), 'modelId', model_id,
      'ownerPartyId', sender, 'condition', 'good', 'conditionNote', '',
      'specificationOverrides', '{}'::jsonb
    )));
  end loop;

  root_handover_id := public.save_handover(null, jsonb_build_object(
    'type', 'transfer', 'senderPartyId', sender, 'recipientPartyId', receiver,
    'senderPartyName', (select name from public.material_custodians where id = sender),
    'recipientPartyName', (select name from public.material_custodians where id = receiver),
    'senderPartyKind', 'eps', 'recipientPartyKind', 'eps',
    'plannedDate', current_date,
    'items', jsonb_build_array(
      jsonb_build_object('materialId', materials[1], 'condition', 'good', 'note', 'Giữ lại', 'groupId', keep_group),
      jsonb_build_object('materialId', materials[2], 'condition', 'good', 'note', 'Giữ lại', 'groupId', keep_group),
      jsonb_build_object('materialId', materials[3], 'condition', 'good', 'note', 'Ghi chú tiếp', 'groupId', onward_group_one),
      jsonb_build_object('materialId', materials[4], 'condition', 'good', 'note', 'Ghi chú tiếp', 'groupId', onward_group_one),
      jsonb_build_object('materialId', materials[5], 'condition', 'good', 'note', 'Ghi chú nhóm hai', 'groupId', onward_group_two)
    )
  ));
  document := public.get_handover(root_handover_id);
  assert (select count(distinct entry.value->>'senderGroupId')
    from jsonb_array_elements(document->'items') entry(value)) = 3,
    'Sender group IDs must survive save and detail read';
  assert document->'items'->0->>'materialId' = materials[1]::text
    and document->'items'->4->>'materialId' = materials[5]::text,
    'Standard handover save must preserve the submitted row order';

  perform public.act_on_handover(root_handover_id, 'send', (document->>'version')::integer, null);
  document := public.get_handover(root_handover_id);
  results := jsonb_build_array(
    jsonb_build_object('materialId', materials[1], 'groupId', keep_group, 'condition', 'good', 'note', 'Giữ lại', 'outcome', 'received'),
    jsonb_build_object('materialId', materials[2], 'groupId', keep_group, 'condition', 'good', 'note', 'Giữ lại', 'outcome', 'received'),
    jsonb_build_object('materialId', materials[3], 'groupId', onward_group_one, 'condition', 'good', 'note', 'Ghi chú tiếp', 'outcome', 'received', 'onwardRecipientPartyId', recipient),
    jsonb_build_object('materialId', materials[4], 'groupId', onward_group_one, 'condition', 'good', 'note', 'Ghi chú tiếp', 'outcome', 'received', 'onwardRecipientPartyId', recipient),
    jsonb_build_object('materialId', materials[5], 'groupId', onward_group_two, 'condition', 'good', 'note', 'Ghi chú nhóm hai', 'outcome', 'received', 'onwardRecipientPartyId', recipient)
  );
  response := public.confirm_handover_with_distribution(
    root_handover_id, (document->>'version')::integer, 'Ký nhận', results
  );
  assert response->>'handoverId' = root_handover_id::text, 'Confirmation response must identify the root handover';
  assert jsonb_array_length(response->'onwardHandovers') = 1,
    'Multiple receiver groups for one party must create one onward draft';
  child_id := (response->'onwardHandovers'->0->>'id')::uuid;
  assert (select status from public.material_handovers where id = child_id) = 'draft',
    'Onward handover must be a draft';
  assert (select origin_handover_id from public.material_handovers where id = child_id) = root_handover_id,
    'Onward handover must link to its origin';
  assert (select count(*) from public.material_handover_items item where item.handover_id = child_id) = 3,
    'Onward draft must contain only assigned received materials';
  assert (select count(distinct item.sender_group_id) from public.material_handover_items item where item.handover_id = child_id) = 2,
    'Onward draft must retain separate receiver groups';
  assert (select count(*) from public.material_handover_items item
    where item.handover_id = child_id and item.note in ('Ghi chú tiếp', 'Ghi chú nhóm hai')) = 3,
    'Onward draft must retain receiver-edited notes';
  document := public.get_handover(root_handover_id);
  assert jsonb_array_length(document->'onwardHandovers') = 1,
    'Root detail must list accessible onward drafts';
  assert (document->'items'->2->>'receiverGroupId') = onward_group_one::text,
    'Receiver group ID must persist on the root handover';
  assert (document->'items'->2->>'onwardRecipientPartyName') = recipient_name,
    'Root detail must include the selected onward recipient name';

  select count(*) into history_count from public.material_handover_history history
    where history.handover_id in (root_handover_id, child_id);
  repeated_response := public.confirm_handover_with_distribution(
    root_handover_id, (public.get_handover(root_handover_id)->>'version')::integer - 1, 'Ký nhận', results
  );
  assert repeated_response = response, 'An identical confirmation retry must replay the saved response';
  assert (select count(*) from public.material_handovers where origin_handover_id = root_handover_id) = 1,
    'An identical retry must not create a duplicate onward draft';
  assert (select count(*) from public.material_handover_history history
    where history.handover_id in (root_handover_id, child_id)) = history_count,
    'An identical retry must not append history';

  -- A failed child creation must roll back the root signature, item results,
  -- reservations, and every earlier child draft from the same request.
  invalid_handover_id := public.save_handover(null, jsonb_build_object(
    'type', 'transfer', 'senderPartyId', sender, 'recipientPartyId', receiver,
    'senderPartyName', (select name from public.material_custodians where id = sender),
    'recipientPartyName', (select name from public.material_custodians where id = receiver),
    'senderPartyKind', 'eps', 'recipientPartyKind', 'eps', 'plannedDate', current_date,
    'items', jsonb_build_array(
      jsonb_build_object('materialId', rollback_materials[1], 'condition', 'good', 'groupId', gen_random_uuid()),
      jsonb_build_object('materialId', rollback_materials[2], 'condition', 'good', 'groupId', gen_random_uuid())
    )
  ));
  document := public.get_handover(invalid_handover_id);
  perform public.act_on_handover(invalid_handover_id, 'send', (document->>'version')::integer, null);
  document := public.get_handover(invalid_handover_id);
  invalid_results := jsonb_build_array(
    jsonb_build_object('materialId', rollback_materials[1], 'groupId', gen_random_uuid(), 'condition', 'good', 'outcome', 'received', 'onwardRecipientPartyId', recipient),
    jsonb_build_object('materialId', rollback_materials[2], 'groupId', gen_random_uuid(), 'condition', 'good', 'outcome', 'received', 'onwardRecipientPartyId', 'f0000000-0000-4000-8000-000000000001')
  );
  begin
    perform public.confirm_handover_with_distribution(
      invalid_handover_id, (document->>'version')::integer, null, invalid_results
    );
  exception when others then
    rejected := true;
  end;
  assert rejected, 'Invalid onward recipients must fail';
  assert (select status from public.material_handovers where id = invalid_handover_id) = 'pending',
    'Failed onward creation must leave the root pending';
  assert (select count(*) from public.material_handovers where origin_handover_id = invalid_handover_id) = 0,
    'Failed onward creation must leave no child drafts';
  assert (select count(*) from public.materials
    where id = any(rollback_materials) and reserved_handover_id = invalid_handover_id) = 2,
    'Failed onward creation must retain the original reservations';

  -- Warehouse allocation saves and pending edits use a separate RPC. Verify
  -- both paths keep sender groups and that only received rows are forwarded.
  perform set_config('app.materials_handover_actor_party_id', '', true);
  perform set_config('app.materials_handover_transition', '', true);
  perform set_config('app.materials_warehouse_transition', '', true);
  perform set_config('app.materials_warehouse_transition_party_id', '', true);
  insert into public.roles(code, name, is_active)
  values ('GROUPED-WAREHOUSE-' || replace(gen_random_uuid()::text, '-', ''), 'Grouped handover warehouse fixture', true)
  returning id into warehouse_role_id;
  insert into public.role_permissions(role_id, permission_code, scope)
  values
    (warehouse_role_id, 'materials:material:manage', 'assigned_warehouses'),
    (warehouse_role_id, 'materials:handover:manage', 'assigned_warehouses');
  insert into public.user_roles(user_id, role_id) values (actor, warehouse_role_id);
  insert into public.material_custodians(type, code, name)
  values ('warehouse', 'GROUPED-WAREHOUSE-' || replace(gen_random_uuid()::text, '-', ''), 'Kho nhóm thử')
  returning id into warehouse_id;
  insert into public.material_warehouses(custodian_id, address) values (warehouse_id, '');
  insert into public.material_warehouse_accounts(warehouse_id, user_id) values (warehouse_id, actor);
  for index in 1..2 loop
    warehouse_materials := array_append(warehouse_materials, public.save_material(null, null, jsonb_build_object(
      'code', 'GROUPED-WAREHOUSE-MATERIAL-' || gen_random_uuid(), 'modelId', model_id,
      'ownerPartyId', warehouse_id, 'ownerSnapshot', jsonb_build_object('kind', 'warehouse'),
      'condition', 'good', 'conditionNote', '', 'specificationOverrides', '{}'::jsonb
    )));
  end loop;
  warehouse_handover_id := public.save_warehouse_handover(null, jsonb_build_object(
    'mode', 'warehouse_allocation', 'warehouseId', warehouse_id,
    'recipientPartyId', receiver, 'plannedDate', current_date,
    'items', jsonb_build_array(
      jsonb_build_object('materialId', warehouse_materials[1], 'condition', 'good', 'note', 'Kho nhận', 'groupId', warehouse_group_received),
      jsonb_build_object('materialId', warehouse_materials[2], 'condition', 'good', 'note', 'Kho từ chối', 'groupId', warehouse_group_rejected)
    )
  ));
  warehouse_document := public.get_handover(warehouse_handover_id);
  assert (warehouse_document->'items'->0->>'senderGroupId') = warehouse_group_received::text,
    'Warehouse sender groups must survive the initial save';
  perform public.act_on_warehouse_handover(
    warehouse_handover_id, 'send', (warehouse_document->>'version')::integer, null, '[]'::jsonb
  );
  warehouse_document := public.get_handover(warehouse_handover_id);
  perform public.save_open_handover_edit(warehouse_handover_id, jsonb_build_object(
    'expectedVersion', (warehouse_document->>'version')::integer,
    'mode', 'warehouse_allocation', 'warehouseId', warehouse_id,
    'recipientPartyId', receiver, 'plannedDate', current_date,
    'items', jsonb_build_array(
      jsonb_build_object('materialId', warehouse_materials[2], 'condition', 'good', 'note', 'Kho từ chối', 'groupId', warehouse_group_rejected),
      jsonb_build_object('materialId', warehouse_materials[1], 'condition', 'good', 'note', 'Kho nhận', 'groupId', warehouse_group_received)
    )
  ));
  warehouse_document := public.get_handover(warehouse_handover_id);
  assert (warehouse_document->'items'->0->>'senderGroupId') = warehouse_group_rejected::text,
    'Warehouse pending edits must keep the submitted group assignment and row order';
  assert warehouse_document->'items'->0->>'materialId' = warehouse_materials[2]::text,
    'Warehouse pending edits must keep the submitted material order';
  perform public.act_on_warehouse_handover(
    warehouse_handover_id, 'send', (warehouse_document->>'version')::integer, null, '[]'::jsonb
  );
  warehouse_document := public.get_handover(warehouse_handover_id);
  warehouse_results := jsonb_build_array(
    jsonb_build_object('materialId', warehouse_materials[2], 'groupId', warehouse_group_rejected,
      'condition', 'good', 'note', 'Kho từ chối', 'outcome', 'not_received', 'onwardRecipientPartyId', recipient),
    jsonb_build_object('materialId', warehouse_materials[1], 'groupId', warehouse_group_received,
      'condition', 'good', 'note', 'Kho nhận', 'outcome', 'received', 'onwardRecipientPartyId', recipient)
  );
  response := public.confirm_handover_with_distribution(
    warehouse_handover_id, (warehouse_document->>'version')::integer, 'Phân phối sau khi nhận', warehouse_results
  );
  assert jsonb_array_length(response->'onwardHandovers') = 1,
    'Warehouse confirmation must create a single onward draft for received items';
  assert (select count(*) from public.material_handover_items item
    where item.handover_id = (response->'onwardHandovers'->0->>'id')::uuid) = 1,
    'Warehouse non-received items must never appear in an onward draft';
  assert (select onward_recipient_party_id from public.material_handover_items item
    where item.handover_id = warehouse_handover_id and item.material_id = warehouse_materials[2]) is null,
    'Warehouse non-received rows must not persist an onward recipient';
end;
$test$;

rollback;
