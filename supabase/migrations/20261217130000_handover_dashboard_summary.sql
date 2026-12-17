create or replace function public.get_handover_dashboard_summary(
  p_start_date date,
  p_end_date date,
  p_party_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (timezone('Asia/Ho_Chi_Minh', now()))::date;
  v_result jsonb;
begin
  if v_uid is null or not (select public.has_permission('materials:handover:view')) then
    raise exception 'Permission denied to view handovers' using errcode = '42501';
  end if;

  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;

  with recursive party_scope as (
    select c.id
    from public.material_custodians c
    where p_party_id is not null and c.id = p_party_id
    union all
    select child.id
    from public.material_custodians child
    join party_scope ps on child.parent_id = ps.id
  ),
  party_scope_ids as materialized (
    select array_agg(id) as ids from party_scope
  ),
  custodian_ancestors as (
    select
      c.id as origin_id,
      c.id as current_id,
      c.parent_id,
      c.source_type,
      c.type,
      c.name,
      c.short_name,
      c.code,
      0 as depth
    from public.material_custodians c
    union all
    select
      ca.origin_id,
      p.id as current_id,
      p.parent_id,
      p.source_type,
      p.type,
      p.name,
      p.short_name,
      p.code,
      ca.depth + 1
    from custodian_ancestors ca
    join public.material_custodians p on p.id = ca.parent_id
    where ca.depth < 6
  ),
  custodian_rollup as materialized (
    select distinct on (origin_id)
      origin_id,
      current_id as display_party_id,
      name as display_name,
      coalesce(nullif(btrim(short_name), ''), nullif(btrim(code), ''), name) as display_short_name,
      case
        when source_type in ('eps_department', 'eps_team', 'eps_employee') or type in ('department', 'team', 'person') then 'eps'
        when source_type = 'warehouse' or type = 'warehouse' then 'warehouse'
        when source_type = 'external_organization' or type = 'external' then 'external'
        else 'other'
      end as display_kind
    from custodian_ancestors
    order by
      origin_id,
      case when source_type = 'eps_department' then 0 else 1 end,
      depth asc
  ),
  visible_handovers as materialized (
    select
      h.*,
      (h.created_at at time zone 'Asia/Ho_Chi_Minh')::date as created_date_vn,
      (h.status = 'pending' and (h.created_by = v_uid or private.handover_is_waiting_for_me(h))) as needs_my_action
    from public.material_handovers h
    cross join party_scope_ids ps
    where public.can_view_handover(h.id)
      and (
        p_party_id is null
        or h.sender_party_id = any(ps.ids)
        or h.recipient_party_id = any(ps.ids)
        or private.handover_party_scope(h.sender_party_id, h.sender_party_snapshot) = any(ps.ids)
        or private.handover_party_scope(h.recipient_party_id, h.recipient_party_snapshot) = any(ps.ids)
      )
  ),
  handover_item_counts as materialized (
    select
      item.handover_id,
      count(*)::integer as item_count
    from public.material_handover_items item
    join visible_handovers vh on vh.id = item.handover_id
    group by item.handover_id
  ),
  period_handovers as materialized (
    select
      vh.*,
      coalesce(ic.item_count, 0) as item_count
    from visible_handovers vh
    left join handover_item_counts ic on ic.handover_id = vh.id
    where vh.created_date_vn between p_start_date and p_end_date
  ),
  pending_handovers as materialized (
    select
      vh.id,
      vh.code,
      vh.type,
      coalesce(
        nullif(btrim(vh.sender_party_snapshot ->> 'name'), ''),
        sc.display_name,
        '—'
      ) as sender_name,
      coalesce(
        nullif(btrim(vh.recipient_party_snapshot ->> 'name'), ''),
        rc.display_name,
        '—'
      ) as recipient_name,
      coalesce(ic.item_count, 0) as item_count,
      vh.planned_date,
      vh.created_at,
      greatest(0, (v_today - vh.created_date_vn))::integer as waiting_days,
      vh.needs_my_action,
      (vh.planned_date is not null and vh.planned_date < v_today) as is_overdue_planned
    from visible_handovers vh
    left join handover_item_counts ic on ic.handover_id = vh.id
    left join custodian_rollup sc on sc.origin_id = vh.sender_party_id
    left join custodian_rollup rc on rc.origin_id = vh.recipient_party_id
    where vh.status = 'pending'
  ),
  active_loans as materialized (
    select
      vh.id as handover_id,
      vh.code as handover_code,
      coalesce(
        nullif(btrim(vh.recipient_party_snapshot ->> 'name'), ''),
        rc.display_name,
        '—'
      ) as borrower_name,
      count(m.id)::integer as active_loaned_item_count,
      vh.due_date,
      case
        when vh.due_date is not null then (vh.due_date - v_today)::integer
        else null
      end as days_delta
    from visible_handovers vh
    join public.materials m
      on m.active_loan_handover_id = vh.id
      and m.is_active
      and m.status = 'loaned'
    left join custodian_rollup rc on rc.origin_id = vh.recipient_party_id
    where vh.type = 'loan'
      and vh.status = 'completed'
    group by vh.id, vh.code, vh.recipient_party_snapshot, rc.display_name, vh.due_date
  ),
  month_series as (
    select generate_series(
      date_trunc('month', p_start_date)::date,
      date_trunc('month', p_end_date)::date,
      interval '1 month'
    )::date as month_start
  ),
  monthly_agg as (
    select
      date_trunc('month', ph.created_date_vn)::date as month_start,
      count(*) filter (where ph.type = 'transfer')::integer as transfer_count,
      count(*) filter (where ph.type = 'loan')::integer as loan_count,
      count(*) filter (where ph.type = 'return')::integer as return_count,
      coalesce(sum(ph.item_count), 0)::integer as total_items
    from period_handovers ph
    where ph.status <> 'cancelled'
    group by 1
  ),
  party_edges as (
    -- Sender side
    select
      coalesce(sc.display_party_id::text, 'other:' || lower(coalesce(nullif(btrim(ph.sender_party_snapshot ->> 'name'), ''), 'unknown'))) as party_key,
      sc.display_party_id as party_id,
      coalesce(sc.display_name, nullif(btrim(ph.sender_party_snapshot ->> 'name'), ''), 'Đơn vị khác') as party_name,
      coalesce(sc.display_short_name, nullif(btrim(ph.sender_party_snapshot ->> 'name'), ''), 'Khác') as party_short_name,
      coalesce(sc.display_kind, 'other') as party_kind,
      1 as sent_handover,
      0 as received_handover,
      ph.item_count as sent_items,
      0 as received_items,
      case when ph.status = 'pending' then 1 else 0 end as is_pending
    from period_handovers ph
    left join custodian_rollup sc
      on sc.origin_id = coalesce(
        ph.sender_party_id,
        private.handover_party_scope(ph.sender_party_id, ph.sender_party_snapshot)
      )
    where ph.status <> 'cancelled'

    union all

    -- Recipient side
    select
      coalesce(rc.display_party_id::text, 'other:' || lower(coalesce(nullif(btrim(ph.recipient_party_snapshot ->> 'name'), ''), 'unknown'))) as party_key,
      rc.display_party_id as party_id,
      coalesce(rc.display_name, nullif(btrim(ph.recipient_party_snapshot ->> 'name'), ''), 'Đơn vị khác') as party_name,
      coalesce(rc.display_short_name, nullif(btrim(ph.recipient_party_snapshot ->> 'name'), ''), 'Khác') as party_short_name,
      coalesce(rc.display_kind, 'other') as party_kind,
      0 as sent_handover,
      1 as received_handover,
      0 as sent_items,
      ph.item_count as received_items,
      case when ph.status = 'pending' then 1 else 0 end as is_pending
    from period_handovers ph
    left join custodian_rollup rc
      on rc.origin_id = coalesce(
        ph.recipient_party_id,
        private.handover_party_scope(ph.recipient_party_id, ph.recipient_party_snapshot)
      )
    where ph.status <> 'cancelled'
  ),
  party_flow_agg as (
    select
      party_key,
      max(party_id::text)::uuid as party_id,
      max(party_name) as party_name,
      max(party_short_name) as party_short_name,
      max(party_kind) as party_kind,
      sum(sent_handover)::integer as sent_handover_count,
      sum(received_handover)::integer as received_handover_count,
      sum(sent_items)::integer as sent_item_count,
      sum(received_items)::integer as received_item_count,
      sum(is_pending)::integer as pending_count
    from party_edges
    group by party_key
    order by (sum(sent_items) + sum(received_items)) desc, max(party_name) asc
    limit 10
  ),
  completed_items_quality as (
    select
      count(*) filter (where item.receiver_outcome = 'received')::integer as received_item_count,
      count(*) filter (where item.receiver_outcome = 'not_received')::integer as not_received_item_count,
      count(*) filter (
        where item.receiver_outcome = 'received'
          and coalesce(item.receiver_condition, item.sender_condition) = 'good'
      )::integer as good_condition_count,
      count(*) filter (
        where item.receiver_outcome = 'received'
          and coalesce(item.receiver_condition, item.sender_condition) = 'damaged'
      )::integer as damaged_condition_count,
      count(*) filter (
        where item.receiver_outcome = 'received'
          and item.sender_condition = 'good'
          and item.receiver_condition = 'damaged'
      )::integer as degraded_on_receipt_count
    from public.material_handover_items item
    join period_handovers ph on ph.id = item.handover_id
    where ph.status = 'completed'
  ),
  qr_adoption as (
    select
      count(*) filter (where ph.status <> 'cancelled')::integer as eligible_count,
      count(distinct s.handover_id) filter (where ph.status <> 'cancelled')::integer as using_qr_count,
      count(distinct s.handover_id) filter (
        where ph.status <> 'cancelled' and s.mode = 'sender_add'
      )::integer as sender_qr_count,
      count(distinct s.handover_id) filter (
        where ph.status <> 'cancelled' and s.mode = 'receiver_verify'
      )::integer as receiver_qr_count
    from period_handovers ph
    left join public.handover_qr_scan_sessions s
      on s.handover_id = ph.id
      and exists (
        select 1
        from public.handover_qr_scan_events e
        where e.session_id = s.id and e.status = 'accepted'
      )
  ),
  kpi_period as (
    select
      count(*)::integer as total_handovers_in_period,
      coalesce(sum(item_count) filter (where status <> 'cancelled'), 0)::integer as total_items_moved_in_period,
      count(*) filter (where status = 'completed')::integer as completed_count,
      count(*) filter (where status = 'pending')::integer as period_pending_count,
      count(*) filter (where status = 'draft')::integer as draft_count,
      count(*) filter (where status = 'rejected')::integer as rejected_count,
      count(*) filter (where status = 'cancelled')::integer as cancelled_count,
      count(*) filter (where mode = 'standard' and status <> 'cancelled')::integer as mode_standard,
      count(*) filter (where mode = 'warehouse_allocation' and status <> 'cancelled')::integer as mode_warehouse_allocation,
      count(*) filter (where mode = 'warehouse_request' and status <> 'cancelled')::integer as mode_warehouse_request,
      count(*) filter (
        where status <> 'cancelled'
          and exists (
            select 1
            from public.material_handovers child
            where nullif(to_jsonb(child) ->> 'origin_handover_id', '')::uuid = period_handovers.id
          )
      )::integer as with_onward_count,
      round(
        avg(extract(epoch from (completed_at - created_at)) / 3600.0)
          filter (where status = 'completed' and completed_at is not null and completed_at >= created_at),
        1
      )::double precision as avg_confirmation_hours
    from period_handovers
  )
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'totalHandoversInPeriod', kp.total_handovers_in_period,
      'totalItemsMovedInPeriod', kp.total_items_moved_in_period,
      'pendingCount', (select count(*)::integer from pending_handovers),
      'pendingNeedsActionCount', (select count(*) filter (where needs_my_action)::integer from pending_handovers),
      'pendingOverduePlannedCount', (select count(*) filter (where is_overdue_planned)::integer from pending_handovers),
      'loanedMaterialsCount', coalesce((select sum(active_loaned_item_count)::integer from active_loans), 0),
      'overdueLoanMaterialsCount', coalesce((select sum(active_loaned_item_count) filter (where days_delta < 0)::integer from active_loans), 0),
      'overdueLoanHandoversCount', (select count(*) filter (where days_delta < 0)::integer from active_loans),
      'completionRate', case
        when (kp.completed_count + kp.period_pending_count + kp.rejected_count + kp.cancelled_count) > 0
          then round(
            kp.completed_count::numeric
              / (kp.completed_count + kp.period_pending_count + kp.rejected_count + kp.cancelled_count)::numeric,
            4
          )::double precision
        else 0
      end,
      'avgConfirmationHours', kp.avg_confirmation_hours,
      'rejectedInPeriodCount', kp.rejected_count
    ),
    'monthlyTrend', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'month', to_char(ms.month_start, 'YYYY-MM'),
          'transferCount', coalesce(ma.transfer_count, 0),
          'loanCount', coalesce(ma.loan_count, 0),
          'returnCount', coalesce(ma.return_count, 0),
          'totalItems', coalesce(ma.total_items, 0)
        )
        order by ms.month_start
      )
      from month_series ms
      left join monthly_agg ma on ma.month_start = ms.month_start
    ), '[]'::jsonb),
    'statusBreakdown', jsonb_build_object(
      'completed', kp.completed_count,
      'pending', kp.period_pending_count,
      'draft', kp.draft_count,
      'rejected', kp.rejected_count,
      'cancelled', kp.cancelled_count
    ),
    'modeBreakdown', jsonb_build_object(
      'standard', kp.mode_standard,
      'warehouseAllocation', kp.mode_warehouse_allocation,
      'warehouseRequest', kp.mode_warehouse_request,
      'withOnwardCount', kp.with_onward_count
    ),
    'partyFlow', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'partyKey', pf.party_key,
          'partyId', pf.party_id,
          'partyName', pf.party_name,
          'partyShortName', pf.party_short_name,
          'partyKind', pf.party_kind,
          'sentHandoverCount', pf.sent_handover_count,
          'receivedHandoverCount', pf.received_handover_count,
          'sentItemCount', pf.sent_item_count,
          'receivedItemCount', pf.received_item_count,
          'pendingCount', pf.pending_count
        )
        order by (pf.sent_item_count + pf.received_item_count) desc, pf.party_name asc
      )
      from party_flow_agg pf
    ), '[]'::jsonb),
    'qualityMetrics', jsonb_build_object(
      'receivedItemCount', coalesce(q.received_item_count, 0),
      'notReceivedItemCount', coalesce(q.not_received_item_count, 0),
      'goodConditionCount', coalesce(q.good_condition_count, 0),
      'damagedConditionCount', coalesce(q.damaged_condition_count, 0),
      'degradedOnReceiptCount', coalesce(q.degraded_on_receipt_count, 0),
      'handoversUsingQrCount', coalesce(qr.using_qr_count, 0),
      'senderQrSessionHandoverCount', coalesce(qr.sender_qr_count, 0),
      'receiverQrSessionHandoverCount', coalesce(qr.receiver_qr_count, 0),
      'eligibleHandoversForQrCount', coalesce(qr.eligible_count, 0)
    ),
    'urgentPendingHandovers', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'code', p.code,
          'type', p.type,
          'senderName', p.sender_name,
          'recipientName', p.recipient_name,
          'itemCount', p.item_count,
          'plannedDate', p.planned_date,
          'createdAt', p.created_at,
          'waitingDays', p.waiting_days,
          'needsMyAction', p.needs_my_action,
          'isOverduePlanned', p.is_overdue_planned
        )
        order by p.needs_my_action desc, p.is_overdue_planned desc, p.created_at asc, p.id asc
      )
      from (
        select *
        from pending_handovers
        order by needs_my_action desc, is_overdue_planned desc, created_at asc, id asc
        limit 6
      ) p
    ), '[]'::jsonb),
    'overdueAndUpcomingLoans', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'handoverId', l.handover_id,
          'handoverCode', l.handover_code,
          'borrowerName', l.borrower_name,
          'activeLoanedItemCount', l.active_loaned_item_count,
          'dueDate', l.due_date,
          'daysDelta', l.days_delta
        )
        order by l.due_date asc nulls last, l.handover_id asc
      )
      from (
        select *
        from active_loans
        where due_date is not null
        order by due_date asc, handover_id asc
        limit 6
      ) l
    ), '[]'::jsonb)
  )
  into v_result
  from kpi_period kp
  cross join completed_items_quality q
  cross join qr_adoption qr;

  return v_result;
end;
$$;

revoke all on function public.get_handover_dashboard_summary(date, date, uuid) from public, anon;
grant execute on function public.get_handover_dashboard_summary(date, date, uuid) to authenticated;

notify pgrst, 'reload schema';
