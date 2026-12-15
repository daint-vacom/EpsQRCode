alter table public.material_handover_items add column sender_note text;

-- Completed legacy items only have the shared note. Use that available value
-- for both sides because their original sender notes cannot be reconstructed.
update public.material_handover_items set sender_note = note where note is not null;

create function private.capture_handover_sender_note()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.sender_note := new.note;
  elsif new.receiver_condition is null and new.receiver_outcome = 'pending' then
    new.sender_note := new.note;
  end if;
  return new;
end;
$$;

revoke all on function private.capture_handover_sender_note() from public, anon, authenticated;

create trigger material_handover_items_capture_sender_note
before insert or update of note, receiver_condition, receiver_outcome
on public.material_handover_items
for each row execute function private.capture_handover_sender_note();

create or replace function public.get_handover(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_document jsonb;
  v_items jsonb;
begin
  if auth.uid() is null or not public.can_view_handover(p_id) then
    raise exception 'Permission denied to view handover' using errcode = '42501';
  end if;

  v_document := private.scoped_handover_json(p_id);
  select coalesce(jsonb_agg(entry.value || jsonb_build_object('senderNote', item.sender_note)
    order by entry.position), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(v_document -> 'items') with ordinality as entry(value, position)
  join public.material_handover_items item
    on item.handover_id = p_id and item.id = (entry.value ->> 'id')::uuid;

  return jsonb_set(v_document, '{items}', v_items);
end;
$$;
