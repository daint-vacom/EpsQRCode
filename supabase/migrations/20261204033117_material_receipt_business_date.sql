alter table public.material_receipts
  add column received_on date;

alter table public.material_receipts
  disable trigger material_receipts_scope_guard;

update public.material_receipts
set received_on = (created_at at time zone 'Asia/Ho_Chi_Minh')::date
where received_on is null;

alter table public.material_receipts
  enable trigger material_receipts_scope_guard;

alter table public.material_receipts
  alter column received_on set default ((now() at time zone 'Asia/Ho_Chi_Minh')::date),
  alter column received_on set not null;

create or replace function public.material_receipt_json(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id',r.id,'code',r.code,'status',r.status,'warehouse',public.material_party_json(r.warehouse_id),
    'warehouseId',r.warehouse_id,'note',r.note,'receivedOn',r.received_on,'version',r.version,
    'createdBy',r.created_by,'confirmedBy',r.confirmed_by,'completedBy',r.completed_by,
    'createdAt',r.created_at,'confirmedAt',r.confirmed_at,'completedAt',r.completed_at,
    'updatedAt',r.updated_at,
    'totalItems',(select count(*) from public.material_receipt_items i where i.receipt_id=r.id and i.status='active'),
    'receivedItems',(select count(distinct i.material_id) from public.material_receipt_items i
      join public.material_handover_items hi on hi.material_id=i.material_id
      join public.material_handovers h on h.id=hi.handover_id and h.receipt_id=r.id and h.status='completed'
      where i.receipt_id=r.id and i.status='active' and hi.receiver_outcome='received'),
    'pendingAllocationItems',(select count(distinct item.material_id)
      from public.material_handover_items item join public.material_handovers handover on handover.id=item.handover_id
      where handover.receipt_id=r.id and handover.status in ('draft','pending','awaiting_warehouse_approval')),
    'allocationsClosed',(r.status in ('completed','cancelled')),
    'lines',coalesce((select jsonb_agg(jsonb_build_object(
      'id',line.id,'modelId',line.model_id,'model',case when line.model_id is null then line.proposed_model else jsonb_build_object(
        'id',model.id,'code',model.code,'name',model.name,'groupId',model.group_id,
        'requiresInspection',model.requires_inspection,'externalCodes',model.external_codes,
        'specifications',model.specifications) end,
      'externalCode',line.external_code,'quantity',line.quantity,'sortOrder',line.sort_order,
      'receivingPartyId',line.receiving_party_id,
      'specificationOverrides',line.specification_overrides,
      'specificationOverrideLabels',line.specification_override_labels,
      'representative',case when representative.id is null then null else jsonb_build_object(
        'id',representative.id,'materialValues',representative.material_values,
        'images',representative.images,'publicDisplaySettings',representative.public_display_settings,
        'publicSpecificationSettings',representative.public_specification_settings) end,
      'items',coalesce((select jsonb_agg(jsonb_build_object(
        'id',item.id,'materialId',item.material_id,'representativeId',item.representative_id,
        'serialNumber',item.serial_number,'condition',item.condition,'conditionNote',item.condition_note,
        'note',item.note,'status',item.status,'voidReason',item.void_reason,'material',item.material_snapshot,
        'currentSpecificationOverrides',case when item.material_id is null then null else (
          select material.specification_overrides from public.materials material where material.id=item.material_id) end,
        'currentSpecificationOverrideLabels',case when item.material_id is null then null else (
          select material.specification_override_labels from public.materials material where material.id=item.material_id) end
      ) order by item.sort_order,item.id) from public.material_receipt_items item where item.line_id=line.id),'[]'::jsonb)
    ) order by line.sort_order,line.id) from public.material_receipt_lines line
      left join public.material_models model on model.id=line.model_id
      left join public.material_receipt_representatives representative on representative.line_id=line.id
      where line.receipt_id=r.id),'[]'::jsonb)
  ) from public.material_receipts r where r.id=p_id
$$;
revoke all on function public.material_receipt_json(uuid) from public, anon, authenticated;

alter function public.save_material_receipt(uuid, jsonb)
  rename to save_material_receipt_with_request_registration;
revoke all on function public.save_material_receipt_with_request_registration(uuid, jsonb)
  from public, anon, authenticated;

create or replace function public.save_material_receipt(p_id uuid, p_values jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_received_on date;
  v_received_on_text text;
  v_id uuid;
  v_history_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_received_on_text := nullif(btrim(p_values->>'receivedOn'), '');
  if v_received_on_text is not null then
    if v_received_on_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Invalid receipt date' using errcode = '22023';
    end if;
    begin
      v_received_on := v_received_on_text::date;
    exception
      when invalid_datetime_format or datetime_field_overflow then
        raise exception 'Invalid receipt date' using errcode = '22023';
    end;
  end if;

  v_id := public.save_material_receipt_with_request_registration(p_id, p_values);

  if v_received_on is not null then
    update public.material_receipts
    set received_on = v_received_on
    where id = v_id;

    select history.id into v_history_id
    from public.material_receipt_history history
    where history.receipt_id = v_id
    order by history.created_at desc, history.id desc
    limit 1;

    if v_history_id is not null then
      update public.material_receipt_history
      set after_state = public.material_receipt_json(v_id)
      where id = v_history_id;
    end if;
  end if;

  return v_id;
end;
$$;
revoke all on function public.save_material_receipt(uuid, jsonb) from public, anon;
grant execute on function public.save_material_receipt(uuid, jsonb) to authenticated;
