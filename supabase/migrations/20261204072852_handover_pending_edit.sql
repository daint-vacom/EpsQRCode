-- Saving an edited, pending handover invalidates its existing confirmations
-- and returns it to draft in the same transaction. The existing save routines
-- then rewrite the items and reservations using their normal validation.
create or replace function public.save_open_handover_edit(
  p_id uuid,
  p_values jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.material_handovers%rowtype;
  v_actor_party_id uuid;
  v_saved_id uuid;
  v_history_id uuid;
begin
  if auth.uid() is null
    or not public.has_permission('materials:handover:manage') then
    raise exception 'Permission denied to manage handovers' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'An existing handover is required' using errcode = '22023';
  end if;

  select * into v_row
  from public.material_handovers
  where id = p_id
  for update;
  if not found then
    raise exception 'Handover not found' using errcode = 'P0002';
  end if;
  if v_row.status <> 'pending' then
    raise exception 'Only a pending handover can be edited this way' using errcode = '55000';
  end if;
  if (p_values->>'expectedVersion')::integer is distinct from v_row.version then
    raise exception 'Handover changed; reload before saving' using errcode = '40001';
  end if;

  v_actor_party_id := case
    when v_row.mode = 'warehouse_request' then coalesce(
      v_row.recipient_party_id,
      nullif(v_row.recipient_party_snapshot->>'scopePartyId', '')::uuid,
      nullif(v_row.recipient_party_snapshot->>'handoverScopePartyId', '')::uuid
    )
    else coalesce(
      v_row.sender_party_id,
      nullif(v_row.sender_party_snapshot->>'scopePartyId', '')::uuid,
      nullif(v_row.sender_party_snapshot->>'handoverScopePartyId', '')::uuid
    )
  end;
  if v_actor_party_id is null
    or not public.has_scoped_permission('materials:handover:manage', v_actor_party_id)
    or not public.material_can_represent(v_actor_party_id) then
    raise exception 'You do not represent the party that can edit this handover' using errcode = '42501';
  end if;

  if v_row.mode = 'standard' then
    perform pg_catalog.set_config(
      'app.materials_handover_actor_party_id', v_actor_party_id::text, true
    );
  else
    perform pg_catalog.set_config('app.materials_warehouse_transition', 'true', true);
    perform pg_catalog.set_config(
      'app.materials_warehouse_transition_party_id', v_actor_party_id::text, true
    );
  end if;

  update public.material_handovers
  set status = 'draft'
  where id = p_id;

  if v_row.mode = 'standard' then
    v_saved_id := public.save_handover(p_id, p_values);
  elsif v_row.mode in ('warehouse_allocation', 'warehouse_request') then
    v_saved_id := public.save_warehouse_handover(p_id, p_values);
  else
    raise exception 'Unsupported handover mode' using errcode = '22023';
  end if;

  select history.id into v_history_id
  from public.material_handover_history history
  where history.handover_id = p_id
    and history.action = 'updated'
  order by history.created_at desc, history.id desc
  limit 1;
  if v_history_id is null then
    raise exception 'The handover update was not recorded' using errcode = '55000';
  end if;
  update public.material_handover_history
  set from_status = v_row.status, to_status = 'draft'
  where id = v_history_id;

  return v_saved_id;
end;
$$;

revoke all on function public.save_open_handover_edit(uuid, jsonb)
  from public, anon;
grant execute on function public.save_open_handover_edit(uuid, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
