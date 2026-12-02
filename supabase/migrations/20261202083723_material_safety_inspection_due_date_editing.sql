create or replace function public.update_material_safety_inspection_next_due_date(
  p_material_id uuid,
  p_inspection_type_id uuid,
  p_next_due_date date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_config record;
  v_current_due_date date;
  v_draft_id uuid;
  v_inspector_name text;
  v_draft_attachments jsonb;
  v_removed_attachment_paths jsonb := '[]'::jsonb;
  v_replacement_inspection_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_material_id is null or p_inspection_type_id is null
    or p_next_due_date is null then
    raise exception 'Material, inspection type, and next due date are required'
      using errcode = '22023';
  end if;
  if not exists (
    select 1
    from public.materials material
    where material.id = p_material_id
      and material.is_active
      and (
        public.has_scoped_permission(
          'materials:material:manage', material.owner_party_id
        )
        or (
          material.borrower_party_id is not null
          and public.has_scoped_permission(
            'materials:material:manage', material.borrower_party_id
          )
        )
      )
  ) then
    raise exception 'Permission denied to manage material safety inspections'
      using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock_shared(
    pg_catalog.hashtextextended(p_inspection_type_id::text, 1)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_material_id::text || ':' || p_inspection_type_id::text, 0
    )
  );

  select * into v_config
  from private.effective_material_safety_inspection_types(p_material_id) config
  where config.type_id = p_inspection_type_id
    and config.enabled
    and config.interval_value is not null
    and config.interval_unit is not null;
  if not found then
    raise exception 'Inspection type is not applied to this material'
      using errcode = '22023';
  end if;

  select schedule.due_date into v_current_due_date
  from public.material_safety_inspection_schedules schedule
  where schedule.material_id = p_material_id
    and schedule.type_id = p_inspection_type_id
  for update;

  if v_current_due_date is not distinct from p_next_due_date then
    return jsonb_build_object(
      'removedAttachmentPaths', '[]'::jsonb,
      'replacedDraft', false
    );
  end if;

  select inspection.id, inspection.inspector_name, inspection.attachments
    into v_draft_id, v_inspector_name, v_draft_attachments
  from public.material_safety_inspections inspection
  where inspection.material_id = p_material_id
    and inspection.inspection_type_id = p_inspection_type_id
    and inspection.status = 'in_progress'
  order by inspection.created_at, inspection.id
  limit 1
  for update;

  insert into public.material_safety_inspection_schedules (
    material_id, type_id, anchor_date, due_date, updated_at
  ) values (
    p_material_id, p_inspection_type_id, p_next_due_date, p_next_due_date,
    timezone('utc', now())
  )
  on conflict (material_id, type_id) do update
    set due_date = excluded.due_date,
        updated_at = excluded.updated_at;

  if v_draft_id is not null then
    select coalesce(
      jsonb_agg(attachment.value ->> 'storagePath'), '[]'::jsonb
    )
    into v_removed_attachment_paths
    from jsonb_array_elements(coalesce(v_draft_attachments, '[]'::jsonb))
      as attachment(value)
    where nullif(attachment.value ->> 'storagePath', '') is not null;

    delete from public.material_safety_inspections inspection
    where inspection.id = v_draft_id
      and inspection.status = 'in_progress';
    if not found then
      raise exception 'Inspection draft was changed before its due date could be updated'
        using errcode = '40001';
    end if;

    v_replacement_inspection_id :=
      public.start_material_safety_inspection_draft(
        p_material_id,
        p_inspection_type_id,
        v_inspector_name,
        (p_next_due_date + time '12:00') at time zone 'Asia/Ho_Chi_Minh'
      );
  end if;

  return jsonb_build_object(
    'removedAttachmentPaths', v_removed_attachment_paths,
    'replacedDraft', v_draft_id is not null,
    'inspectionId', v_replacement_inspection_id
  );
end;
$$;

revoke all on function public.update_material_safety_inspection_next_due_date(
  uuid, uuid, date
) from public, anon;
grant execute on function public.update_material_safety_inspection_next_due_date(
  uuid, uuid, date
) to authenticated;

notify pgrst, 'reload schema';
