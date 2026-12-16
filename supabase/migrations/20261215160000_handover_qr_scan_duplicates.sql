-- Add duplicate scan status tracking and context material sync for remote QR scan sessions.

alter table public.handover_qr_scan_events
  drop constraint if exists handover_qr_scan_events_status_check;

alter table public.handover_qr_scan_events
  add constraint handover_qr_scan_events_status_check
  check (status in ('accepted', 'duplicate', 'rejected'));

create or replace function public.sync_handover_qr_scan_materials(
  p_session_id uuid,
  p_material_ids uuid[]
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  update public.handover_qr_scan_sessions
  set context = coalesce(context, '{}'::jsonb) || jsonb_build_object(
        'existingMaterialIds', coalesce(to_jsonb(p_material_ids), '[]'::jsonb),
        'syncedAt', timezone('utc', now())
      ),
      updated_at = timezone('utc', now())
  where id = p_session_id
    and created_by = v_user_id
    and status = 'active';

  return found;
end;
$$;

create or replace function public.get_handover_qr_scan_session_by_token(
  p_token text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.handover_qr_scan_sessions%rowtype;
  v_effective_status text;
  v_handover_code text;
  v_recent_events jsonb;
begin
  if v_user_id is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  select *
  into v_session
  from public.handover_qr_scan_sessions s
  where s.token = nullif(btrim(p_token), '');

  if v_session.id is null then
    raise exception using errcode = 'P0002',
      message = 'Không tìm thấy phiên quét mã QR.';
  end if;

  if v_session.created_by <> v_user_id then
    raise exception using errcode = '42501',
      message = 'Phiên quét này thuộc tài khoản khác.';
  end if;

  v_effective_status := case
    when v_session.status = 'active' and v_session.expires_at <= timezone('utc', now())
      then 'expired'
    else v_session.status
  end;

  if v_session.handover_id is not null then
    select h.code
    into v_handover_code
    from public.material_handovers h
    where h.id = v_session.handover_id;
  end if;

  select coalesce(jsonb_agg(event_row order by event_row.seq desc), '[]'::jsonb)
  into v_recent_events
  from (
    select
      e.seq,
      e.material_id as "materialId",
      e.material_code as "materialCode",
      e.material_name as "materialName",
      e.status,
      (e.status = 'accepted') as accepted,
      e.message,
      e.created_at as "createdAt"
    from public.handover_qr_scan_events e
    where e.session_id = v_session.id
    order by e.seq desc
    limit 20
  ) as event_row;

  return jsonb_build_object(
    'sessionId', v_session.id,
    'token', v_session.token,
    'mode', v_session.mode,
    'handoverId', v_session.handover_id,
    'handoverCode', v_handover_code,
    'context', v_session.context,
    'status', v_effective_status,
    'expiresAt', v_session.expires_at,
    'recentEvents', v_recent_events
  );
end;
$$;

create or replace function public.submit_handover_qr_scan_event(
  p_token text,
  p_material_id uuid default null,
  p_material_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.handover_qr_scan_sessions%rowtype;
  v_target_material_id uuid := p_material_id;
  v_trimmed_code text := nullif(btrim(p_material_code), '');
  v_event_status text := 'rejected';
  v_accepted boolean := false;
  v_message text;
  v_material jsonb;
  v_code text;
  v_name text;
  v_handover_code text;
  v_resolved record;
  v_event public.handover_qr_scan_events%rowtype;
  v_existing_ids uuid[] := '{}'::uuid[];
  v_synced_at timestamptz;
  v_is_duplicate boolean := false;
begin
  if v_user_id is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  select *
  into v_session
  from public.handover_qr_scan_sessions s
  where s.token = nullif(btrim(p_token), '')
  for update;

  if v_session.id is null then
    raise exception using errcode = 'P0002',
      message = 'Không tìm thấy phiên quét mã QR.';
  end if;

  if v_session.created_by <> v_user_id then
    raise exception using errcode = '42501',
      message = 'Phiên quét này thuộc tài khoản khác.';
  end if;

  if v_session.status <> 'active' then
    return jsonb_build_object(
      'status', 'rejected',
      'accepted', false,
      'sessionStatus', 'closed',
      'message', 'Phiên quét trên máy tính đã đóng.'
    );
  end if;

  if v_session.expires_at <= timezone('utc', now()) then
    update public.handover_qr_scan_sessions
    set status = 'closed',
        updated_at = timezone('utc', now())
    where id = v_session.id;

    return jsonb_build_object(
      'status', 'rejected',
      'accepted', false,
      'sessionStatus', 'expired',
      'message', 'Phiên quét đã hết hạn.'
    );
  end if;

  if v_target_material_id is null and v_trimmed_code is not null then
    select item.id
    into v_target_material_id
    from public.materials item
    where lower(btrim(item.code)) = lower(v_trimmed_code)
    order by item.is_active desc, item.created_at desc
    limit 1;

    if v_target_material_id is null then
      return jsonb_build_object(
        'status', 'rejected',
        'accepted', false,
        'sessionStatus', 'active',
        'message', format('Không tìm thấy vật tư có mã %s.', v_trimmed_code)
      );
    end if;
  end if;

  if v_target_material_id is null then
    return jsonb_build_object(
      'status', 'rejected',
      'accepted', false,
      'sessionStatus', 'active',
      'message', 'Không xác định được mã vật tư từ QR.'
    );
  end if;

  if jsonb_typeof(v_session.context -> 'existingMaterialIds') = 'array' then
    select coalesce(array_agg(elem::uuid), '{}'::uuid[])
    into v_existing_ids
    from jsonb_array_elements_text(v_session.context -> 'existingMaterialIds') as elem
    where elem ~* '^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$';
  end if;

  v_synced_at := coalesce(
    nullif(v_session.context ->> 'syncedAt', '')::timestamptz,
    v_session.created_at
  );

  v_is_duplicate := (
    v_target_material_id = any(v_existing_ids)
    or exists (
      select 1
      from public.handover_qr_scan_events prev
      where prev.session_id = v_session.id
        and prev.material_id = v_target_material_id
        and prev.status = 'accepted'
        and prev.created_at >= v_synced_at
    )
  );

  if v_session.mode = 'sender_add' then
    if v_is_duplicate then
      v_event_status := 'duplicate';
      v_accepted := false;
      if public.can_view_material_current(v_target_material_id) then
        select
          item.code,
          coalesce(nullif(btrim(item.name_override), ''), item.model_snapshot ->> 'name')
        into v_code, v_name
        from public.materials item
        where item.id = v_target_material_id;
      end if;
      v_message := format(
        'Vật tư %s đã có trong phiếu.',
        coalesce(v_code, v_target_material_id::text)
      );
    else
      select *
      into v_resolved
      from private.resolve_handover_scan_material(
        v_target_material_id,
        v_session.context -> 'materialFilters',
        nullif(v_session.context ->> 'allowReservedByHandoverId', '')::uuid
      );

      v_accepted := coalesce(v_resolved.accepted, false);
      v_event_status := case when v_accepted then 'accepted' else 'rejected' end;
      v_message := v_resolved.message;
      v_material := v_resolved.material;

      if v_material is not null then
        v_code := v_material ->> 'code';
        v_name := coalesce(
          nullif(btrim(v_material ->> 'nameOverride'), ''),
          v_material -> 'modelSnapshot' ->> 'name'
        );
        v_message := coalesce(
          v_message,
          format('Đã gửi vật tư %s sang máy tính.', coalesce(v_code, v_target_material_id::text))
        );
      elsif public.can_view_material_current(v_target_material_id) then
        select
          item.code,
          coalesce(nullif(btrim(item.name_override), ''), item.model_snapshot ->> 'name')
        into v_code, v_name
        from public.materials item
        where item.id = v_target_material_id;
      end if;
    end if;
  else
    if not public.can_view_handover(v_session.handover_id) then
      raise exception using errcode = '42501',
        message = 'Bạn không có quyền truy cập phiếu bàn giao này.';
    end if;

    select h.code
    into v_handover_code
    from public.material_handovers h
    where h.id = v_session.handover_id;

    select
      coalesce(hi.material_snapshot ->> 'code', m.code),
      coalesce(
        nullif(btrim(hi.material_snapshot ->> 'nameOverride'), ''),
        hi.material_snapshot -> 'modelSnapshot' ->> 'name',
        nullif(btrim(m.name_override), ''),
        m.model_snapshot ->> 'name'
      )
    into v_code, v_name
    from public.material_handover_items hi
    left join public.materials m on m.id = hi.material_id
    where hi.handover_id = v_session.handover_id
      and hi.material_id = v_target_material_id
    limit 1;

    if v_code is not null then
      if v_is_duplicate then
        v_event_status := 'duplicate';
        v_accepted := false;
        v_message := format('Vật tư %s đã được đối chiếu trước đó.', v_code);
      else
        v_event_status := 'accepted';
        v_accepted := true;
        v_message := format('Đã đối chiếu vật tư %s.', v_code);
      end if;
    else
      v_event_status := 'rejected';
      v_accepted := false;
      if public.can_view_material_current(v_target_material_id) then
        select
          item.code,
          coalesce(nullif(btrim(item.name_override), ''), item.model_snapshot ->> 'name')
        into v_code, v_name
        from public.materials item
        where item.id = v_target_material_id;
      end if;
      v_message := format(
        'Vật tư %s không thuộc phiếu bàn giao %s.',
        coalesce(v_code, v_target_material_id::text),
        coalesce(v_handover_code, '')
      );
    end if;
  end if;

  insert into public.handover_qr_scan_events (
    session_id,
    material_id,
    scanned_by,
    status,
    message,
    material_code,
    material_name
  )
  values (
    v_session.id,
    v_target_material_id,
    v_user_id,
    v_event_status,
    v_message,
    v_code,
    v_name
  )
  returning * into v_event;

  update public.handover_qr_scan_sessions
  set updated_at = timezone('utc', now())
  where id = v_session.id;

  return jsonb_build_object(
    'seq', v_event.seq,
    'status', v_event_status,
    'accepted', v_accepted,
    'sessionStatus', 'active',
    'materialId', v_target_material_id,
    'materialCode', v_code,
    'materialName', v_name,
    'message', v_message,
    'createdAt', v_event.created_at
  );
end;
$$;

create or replace function public.poll_handover_qr_scan_events(
  p_session_id uuid,
  p_after_seq bigint default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.handover_qr_scan_sessions%rowtype;
  v_effective_status text;
  v_events jsonb;
begin
  if v_user_id is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  select *
  into v_session
  from public.handover_qr_scan_sessions s
  where s.id = p_session_id;

  if v_session.id is null then
    raise exception using errcode = 'P0002',
      message = 'Không tìm thấy phiên quét mã QR.';
  end if;

  if v_session.created_by <> v_user_id then
    raise exception using errcode = '42501',
      message = 'Phiên quét này thuộc tài khoản khác.';
  end if;

  v_effective_status := case
    when v_session.status = 'active' and v_session.expires_at <= timezone('utc', now())
      then 'expired'
    else v_session.status
  end;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'seq', e.seq,
        'materialId', e.material_id,
        'materialCode', e.material_code,
        'materialName', e.material_name,
        'status', e.status,
        'accepted', (e.status = 'accepted'),
        'message', e.message,
        'createdAt', e.created_at,
        'material', case
          when e.status = 'accepted'
            and v_session.mode = 'sender_add'
            and public.can_view_material_current(e.material_id)
            then public.material_json(e.material_id)
          else null
        end
      )
      order by e.seq asc
    ),
    '[]'::jsonb
  )
  into v_events
  from public.handover_qr_scan_events e
  where e.session_id = v_session.id
    and e.seq > coalesce(p_after_seq, 0);

  return jsonb_build_object(
    'sessionId', v_session.id,
    'status', v_effective_status,
    'expiresAt', v_session.expires_at,
    'events', v_events
  );
end;
$$;

revoke all on function public.sync_handover_qr_scan_materials(uuid, uuid[]) from public, anon;
grant execute on function public.sync_handover_qr_scan_materials(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
