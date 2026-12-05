alter function public.apply_material_receipt_inline_update_with_registration(
  uuid, integer, text, uuid, text, jsonb, jsonb, text, jsonb
)
rename to apply_material_receipt_inline_update_with_registration_without_received_on;

revoke all on function public.apply_material_receipt_inline_update_with_registration_without_received_on(
  uuid, integer, text, uuid, text, jsonb, jsonb, text, jsonb
) from public, anon, authenticated;

create function public.apply_material_receipt_inline_update_with_registration(
  p_id uuid,
  p_expected_version integer,
  p_preview_token text,
  p_warehouse_id uuid,
  p_note text,
  p_lines jsonb,
  p_cancel_handover_ids jsonb,
  p_request_registration_scope text,
  p_request_registration_party_ids jsonb,
  p_received_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saved_id uuid;
begin
  if p_received_on is null or not isfinite(p_received_on) then
    raise exception 'Invalid receipt date' using errcode = '22023';
  end if;

  v_saved_id := public.apply_material_receipt_inline_update_with_registration_without_received_on(
    p_id,
    p_expected_version,
    p_preview_token,
    p_warehouse_id,
    p_note,
    p_lines,
    p_cancel_handover_ids,
    p_request_registration_scope,
    p_request_registration_party_ids
  );

  update public.material_receipts
  set received_on = p_received_on
  where id = v_saved_id;

  update public.material_receipt_history history
  set after_state = public.material_receipt_json(v_saved_id)
  where history.id = (
    select latest.id
    from public.material_receipt_history latest
    where latest.receipt_id = v_saved_id
    order by latest.created_at desc, latest.id desc
    limit 1
  );

  return v_saved_id;
end;
$$;

revoke all on function public.apply_material_receipt_inline_update_with_registration(
  uuid, integer, text, uuid, text, jsonb, jsonb, text, jsonb, date
) from public, anon;
grant execute on function public.apply_material_receipt_inline_update_with_registration(
  uuid, integer, text, uuid, text, jsonb, jsonb, text, jsonb, date
) to authenticated;
