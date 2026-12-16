-- Handover QR scanning lookup and remote companion scan sessions (single-workspace).

create table public.handover_qr_scan_sessions (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  handover_id uuid null references public.material_handovers(id) on delete cascade,
  mode text not null check (mode in ('sender_add', 'receiver_verify')),
  context jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object'),
  status text not null default 'active' check (status in ('active', 'closed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_handover_qr_scan_sessions_owner
  on public.handover_qr_scan_sessions (created_by, status, expires_at desc);

create table public.handover_qr_scan_events (
  seq bigint generated always as identity primary key,
  session_id uuid not null references public.handover_qr_scan_sessions(id) on delete cascade,
  material_id uuid not null,
  scanned_by uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('accepted', 'rejected')),
  message text null,
  material_code text null,
  material_name text null,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_handover_qr_scan_events_session_seq
  on public.handover_qr_scan_events (session_id, seq);

alter table public.handover_qr_scan_sessions enable row level security;
alter table public.handover_qr_scan_events enable row level security;
revoke all on public.handover_qr_scan_sessions from anon, authenticated, public;
revoke all on public.handover_qr_scan_events from anon, authenticated, public;

create or replace function private.resolve_handover_scan_material(
  p_material_id uuid,
  p_filters jsonb default '{}'::jsonb,
  p_allow_reserved_by_handover_id uuid default null
)
returns table (
  accepted boolean,
  message text,
  material jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_filters jsonb;
  v_matched_id uuid;
  v_code text;
  v_is_active boolean;
  v_reserved_handover_id uuid;
begin
  if p_material_id is null then
    return query select false, 'Không tìm thấy vật tư.', null::jsonb;
    return;
  end if;

  if not public.has_permission('materials:material:view') then
    return query select false, 'Bạn không có quyền xem thông tin vật tư.', null::jsonb;
    return;
  end if;

  v_filters := coalesce(p_filters, '{}'::jsonb) || jsonb_build_object(
    'id', p_material_id::text,
    'excludeReserved', true
  );
  if p_allow_reserved_by_handover_id is not null then
    v_filters := v_filters || jsonb_build_object(
      'allowReservedByHandoverId', p_allow_reserved_by_handover_id::text
    );
  end if;

  select filtered.id
  into v_matched_id
  from private.filtered_materials(v_filters) as filtered
  limit 1;

  if v_matched_id is not null then
    return query select true, null::text, public.material_json(v_matched_id);
    return;
  end if;

  if not exists (select 1 from public.materials item where item.id = p_material_id)
     or not public.can_view_material_current(p_material_id) then
    return query select
      false,
      'Không tìm thấy vật tư hoặc bạn không có quyền truy cập vật tư này.',
      null::jsonb;
    return;
  end if;

  select item.code, item.is_active, item.reserved_handover_id
  into v_code, v_is_active, v_reserved_handover_id
  from public.materials item
  where item.id = p_material_id;

  if not coalesce(v_is_active, false) then
    return query select
      false,
      format('Vật tư %s đã ngừng hoạt động.', coalesce(v_code, p_material_id::text)),
      null::jsonb;
    return;
  end if;

  if v_reserved_handover_id is not null
     and v_reserved_handover_id is distinct from p_allow_reserved_by_handover_id then
    return query select
      false,
      format('Vật tư %s đang được giữ trong một phiếu bàn giao khác.', coalesce(v_code, p_material_id::text)),
      null::jsonb;
    return;
  end if;

  return query select
    false,
    format('Vật tư %s không thuộc phạm vi bên giao hoặc trạng thái khả dụng của phiếu.', coalesce(v_code, p_material_id::text)),
    null::jsonb;
end;
$$;

revoke all on function private.resolve_handover_scan_material(uuid, jsonb, uuid) from public, anon, authenticated;

create or replace function public.get_handover_scan_material(
  p_material_id uuid,
  p_filters jsonb default '{}'::jsonb,
  p_allow_reserved_by_handover_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result record;
begin
  if auth.uid() is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  select *
  into v_result
  from private.resolve_handover_scan_material(
    p_material_id,
    p_filters,
    p_allow_reserved_by_handover_id
  );

  return jsonb_build_object(
    'accepted', coalesce(v_result.accepted, false),
    'message', v_result.message,
    'material', v_result.material
  );
end;
$$;

create or replace function public.lookup_handover_scan_material_by_code(
  p_code text,
  p_filters jsonb default '{}'::jsonb,
  p_allow_reserved_by_handover_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_trimmed text := nullif(btrim(p_code), '');
  v_material_id uuid;
  v_result record;
begin
  if auth.uid() is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  if v_trimmed is null then
    return jsonb_build_object(
      'accepted', false,
      'message', 'Vui lòng nhập mã vật tư hoặc mã QR hợp lệ.',
      'material', null
    );
  end if;

  select item.id
  into v_material_id
  from public.materials item
  where lower(btrim(item.code)) = lower(v_trimmed)
  order by item.is_active desc, item.created_at desc
  limit 1;

  if v_material_id is null then
    return jsonb_build_object(
      'accepted', false,
      'message', format('Không tìm thấy vật tư có mã %s.', v_trimmed),
      'material', null
    );
  end if;

  select *
  into v_result
  from private.resolve_handover_scan_material(
    v_material_id,
    p_filters,
    p_allow_reserved_by_handover_id
  );

  return jsonb_build_object(
    'accepted', coalesce(v_result.accepted, false),
    'message', v_result.message,
    'material', v_result.material
  );
end;
$$;

create or replace function public.create_handover_qr_scan_session(
  p_handover_id uuid default null,
  p_mode text default 'sender_add',
  p_context jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_token text;
  v_expires_at timestamptz := timezone('utc', now()) + interval '2 hours';
  v_session public.handover_qr_scan_sessions%rowtype;
begin
  if v_user_id is null or not public.has_permission('materials:handover:manage') then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền thao tác phiếu bàn giao.';
  end if;

  if p_mode not in ('sender_add', 'receiver_verify') then
    raise exception using errcode = '22023',
      message = 'Chế độ quét QR không hợp lệ.';
  end if;

  if p_mode = 'receiver_verify' and p_handover_id is null then
    raise exception using errcode = '22023',
      message = 'Phiên đối chiếu bên nhận cần gắn với phiếu bàn giao.';
  end if;

  if p_handover_id is not null and not public.can_view_handover(p_handover_id) then
    raise exception using errcode = '42501',
      message = 'Bạn không có quyền truy cập phiếu bàn giao này.';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  insert into public.handover_qr_scan_sessions (
    token,
    created_by,
    handover_id,
    mode,
    context,
    status,
    expires_at
  )
  values (
    v_token,
    v_user_id,
    p_handover_id,
    p_mode,
    coalesce(p_context, '{}'::jsonb),
    'active',
    v_expires_at
  )
  returning * into v_session;

  return jsonb_build_object(
    'sessionId', v_session.id,
    'token', v_session.token,
    'mode', v_session.mode,
    'handoverId', v_session.handover_id,
    'status', v_session.status,
    'expiresAt', v_session.expires_at
  );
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
  v_accepted boolean := false;
  v_message text;
  v_material jsonb;
  v_code text;
  v_name text;
  v_handover_code text;
  v_resolved record;
  v_event public.handover_qr_scan_events%rowtype;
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
        'accepted', false,
        'sessionStatus', 'active',
        'message', format('Không tìm thấy vật tư có mã %s.', v_trimmed_code)
      );
    end if;
  end if;

  if v_target_material_id is null then
    return jsonb_build_object(
      'accepted', false,
      'sessionStatus', 'active',
      'message', 'Không xác định được mã vật tư từ QR.'
    );
  end if;

  if v_session.mode = 'sender_add' then
    select *
    into v_resolved
    from private.resolve_handover_scan_material(
      v_target_material_id,
      v_session.context -> 'materialFilters',
      nullif(v_session.context ->> 'allowReservedByHandoverId', '')::uuid
    );

    v_accepted := coalesce(v_resolved.accepted, false);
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
      v_accepted := true;
      v_message := format('Đã đối chiếu vật tư %s.', v_code);
    else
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
    case when v_accepted then 'accepted' else 'rejected' end,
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

create or replace function public.close_handover_qr_scan_session(
  p_session_id uuid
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
  set status = 'closed',
      updated_at = timezone('utc', now())
  where id = p_session_id
    and created_by = v_user_id;

  return found;
end;
$$;

revoke all on function public.get_handover_scan_material(uuid, jsonb, uuid) from public, anon;
grant execute on function public.get_handover_scan_material(uuid, jsonb, uuid) to authenticated;

revoke all on function public.lookup_handover_scan_material_by_code(text, jsonb, uuid) from public, anon;
grant execute on function public.lookup_handover_scan_material_by_code(text, jsonb, uuid) to authenticated;

revoke all on function public.create_handover_qr_scan_session(uuid, text, jsonb) from public, anon;
grant execute on function public.create_handover_qr_scan_session(uuid, text, jsonb) to authenticated;

revoke all on function public.get_handover_qr_scan_session_by_token(text) from public, anon;
grant execute on function public.get_handover_qr_scan_session_by_token(text) to authenticated;

revoke all on function public.submit_handover_qr_scan_event(text, uuid, text) from public, anon;
grant execute on function public.submit_handover_qr_scan_event(text, uuid, text) to authenticated;

revoke all on function public.poll_handover_qr_scan_events(uuid, bigint) from public, anon;
grant execute on function public.poll_handover_qr_scan_events(uuid, bigint) to authenticated;

revoke all on function public.close_handover_qr_scan_session(uuid) from public, anon;
grant execute on function public.close_handover_qr_scan_session(uuid) to authenticated;

notify pgrst, 'reload schema';
