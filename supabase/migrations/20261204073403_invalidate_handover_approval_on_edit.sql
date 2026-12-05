alter table public.material_handover_history
  drop constraint material_handover_history_action_check;

alter table public.material_handover_history
  add constraint material_handover_history_action_check
  check (action in (
    'created',
    'updated',
    'sent',
    'warehouse_approved',
    'warehouse_approval_invalidated',
    'confirmed',
    'confirmed_offline',
    'rejected',
    'cancelled'
  ));

create or replace function private.invalidate_warehouse_approval_on_edit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending'
    and new.status = 'draft'
    and old.mode = 'warehouse_request' then
    update public.material_handover_history
    set action = 'warehouse_approval_invalidated'
    where handover_id = old.id
      and action = 'warehouse_approved';
  end if;
  return new;
end;
$$;

revoke all on function private.invalidate_warehouse_approval_on_edit()
  from public, anon, authenticated;

drop trigger if exists material_handovers_invalidate_approval_on_edit
  on public.material_handovers;
create trigger material_handovers_invalidate_approval_on_edit
  before update of status on public.material_handovers
  for each row
  execute function private.invalidate_warehouse_approval_on_edit();
