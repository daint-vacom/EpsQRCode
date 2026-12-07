-- Organize uploaded assets by their owning EpsQRCode entity.

alter table public.file_folders
  drop constraint if exists file_folders_entity_reference_check;
alter table public.file_folders
  add constraint file_folders_entity_reference_check check (
    (folder_type = 'entity'
      and subject_type in (
        'material_group',
        'material_model',
        'material',
        'material_handover',
        'material_receipt',
        'material_safety_inspection'
      )
      and subject_id is not null)
    or (folder_type <> 'entity' and subject_type is null and subject_id is null)
  );

alter table public.file_links
  drop constraint if exists file_links_subject_type_check;
alter table public.file_links
  drop constraint if exists file_links_subject_id_fkey;
alter table public.file_links
  add constraint file_links_subject_type_check check (
    subject_type in (
      'material_group',
      'material_model',
      'material',
      'material_handover',
      'material_receipt',
      'material_safety_inspection'
    )
  );

insert into public.file_folders (name, folder_type, system_key, sort_order)
values
  ('Mẫu thiết bị', 'system_root', 'material_models', 10),
  ('Nhóm thiết bị', 'system_root', 'material_groups', 20),
  ('Thiết bị', 'system_root', 'materials', 30),
  ('Phiếu bàn giao', 'system_root', 'material_handovers', 40),
  ('Phiếu nhập kho', 'system_root', 'material_receipts', 50),
  ('Phiếu kiểm định an toàn', 'system_root', 'material_safety_inspections', 60)
on conflict do nothing;

update public.file_folders root
set name = root_values.name,
    sort_order = root_values.sort_order
from (values
  ('material_models', 'Mẫu thiết bị', 10),
  ('material_groups', 'Nhóm thiết bị', 20),
  ('materials', 'Thiết bị', 30),
  ('material_handovers', 'Phiếu bàn giao', 40),
  ('material_receipts', 'Phiếu nhập kho', 50),
  ('material_safety_inspections', 'Phiếu kiểm định an toàn', 60)
) as root_values(system_key, name, sort_order)
where root.folder_type = 'system_root'
  and root.system_key = root_values.system_key
  and root.deleted_at is null;

create or replace function private.ensure_file_entity_folder(
  p_subject_type text,
  p_subject_id uuid,
  p_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_system_key text;
  v_parent_id uuid;
  v_folder_id uuid;
begin
  v_system_key := case p_subject_type
    when 'material_group' then 'material_groups'
    when 'material_model' then 'material_models'
    when 'material' then 'materials'
    when 'material_handover' then 'material_handovers'
    when 'material_receipt' then 'material_receipts'
    when 'material_safety_inspection' then 'material_safety_inspections'
    else null
  end;

  if v_system_key is null then
    raise exception 'Unsupported file folder subject type: %', p_subject_type
      using errcode = '22023';
  end if;

  select root.id into v_parent_id
  from public.file_folders root
  where root.folder_type = 'system_root'
    and root.system_key = v_system_key
    and root.deleted_at is null;

  if v_parent_id is null then
    raise exception 'System file folder % is missing', v_system_key
      using errcode = '23514';
  end if;

  insert into public.file_folders (
    parent_id, folder_type, subject_type, subject_id, name, sort_order
  ) values (
    v_parent_id, 'entity', p_subject_type, p_subject_id,
    coalesce(nullif(btrim(p_name), ''), 'Đối tượng đã xóa'), 0
  )
  on conflict (subject_type, subject_id)
    where folder_type = 'entity' and deleted_at is null
  do update set
    parent_id = excluded.parent_id,
    name = excluded.name
  returning id into v_folder_id;

  return v_folder_id;
end;
$$;

revoke all on function private.ensure_file_entity_folder(text, uuid, text)
  from public, anon, authenticated;

create or replace function private.sync_file_entity_folder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject_type text;
  v_name text;
begin
  case tg_table_name
    when 'material_groups' then
      v_subject_type := 'material_group';
      v_name := concat_ws(' · ', new.code, new.name);
    when 'material_models' then
      v_subject_type := 'material_model';
      v_name := concat_ws(' · ', new.code, new.name);
    when 'materials' then
      v_subject_type := 'material';
      v_name := concat_ws(
        ' · ',
        new.code,
        coalesce(
          nullif(btrim(new.name_override), ''),
          nullif(btrim(new.model_snapshot ->> 'name'), ''),
          'Thiết bị'
        )
      );
    when 'material_handovers' then
      v_subject_type := 'material_handover';
      v_name := new.code;
    when 'material_receipts' then
      v_subject_type := 'material_receipt';
      v_name := new.code;
    when 'material_safety_inspections' then
      v_subject_type := 'material_safety_inspection';
      v_name := concat_ws(
        ' · ',
        nullif(btrim(new.inspection_type_name_snapshot), ''),
        to_char(new.inspected_at at time zone 'UTC', 'YYYY-MM-DD')
      );
    else
      raise exception 'Unsupported file folder table: %', tg_table_name
        using errcode = '22023';
  end case;

  perform private.ensure_file_entity_folder(v_subject_type, new.id, v_name);
  return new;
end;
$$;

revoke all on function private.sync_file_entity_folder()
  from public, anon, authenticated;

drop trigger if exists material_groups_create_file_folder
  on public.material_groups;
create trigger material_groups_sync_file_folder
after insert or update of code, name on public.material_groups
for each row execute function private.sync_file_entity_folder();

drop trigger if exists material_models_sync_file_folder
  on public.material_models;
create trigger material_models_sync_file_folder
after insert or update of code, name on public.material_models
for each row execute function private.sync_file_entity_folder();

drop trigger if exists materials_sync_file_folder
  on public.materials;
create trigger materials_sync_file_folder
after insert or update of code, name_override, model_snapshot on public.materials
for each row execute function private.sync_file_entity_folder();

drop trigger if exists material_handovers_sync_file_folder
  on public.material_handovers;
create trigger material_handovers_sync_file_folder
after insert or update of code on public.material_handovers
for each row execute function private.sync_file_entity_folder();

drop trigger if exists material_receipts_sync_file_folder
  on public.material_receipts;
create trigger material_receipts_sync_file_folder
after insert or update of code on public.material_receipts
for each row execute function private.sync_file_entity_folder();

drop trigger if exists material_safety_inspections_sync_file_folder
  on public.material_safety_inspections;
create trigger material_safety_inspections_sync_file_folder
after insert or update of inspected_at, inspection_type_name_snapshot
on public.material_safety_inspections
for each row execute function private.sync_file_entity_folder();

insert into public.file_folders (
  parent_id, folder_type, subject_type, subject_id, name, sort_order
)
select root.id, 'entity', entity.subject_type, entity.subject_id, entity.name, 0
from (
  select id as subject_id, 'material_group'::text as subject_type,
    concat_ws(' · ', code, name) as name from public.material_groups
  union all
  select id, 'material_model', concat_ws(' · ', code, name)
  from public.material_models
  union all
  select id, 'material', concat_ws(
    ' · ', code,
    coalesce(nullif(btrim(name_override), ''),
      nullif(btrim(model_snapshot ->> 'name'), ''), 'Thiết bị')
  ) from public.materials
  union all
  select id, 'material_handover', code from public.material_handovers
  union all
  select id, 'material_receipt', code from public.material_receipts
  union all
  select id, 'material_safety_inspection', concat_ws(
    ' · ', nullif(btrim(inspection_type_name_snapshot), ''),
    to_char(inspected_at at time zone 'UTC', 'YYYY-MM-DD')
  ) from public.material_safety_inspections
) entity
join public.file_folders root
  on root.system_key = case entity.subject_type
    when 'material_group' then 'material_groups'
    when 'material_model' then 'material_models'
    when 'material' then 'materials'
    when 'material_handover' then 'material_handovers'
    when 'material_receipt' then 'material_receipts'
    when 'material_safety_inspection' then 'material_safety_inspections'
  end
 and root.folder_type = 'system_root'
 and root.deleted_at is null
on conflict (subject_type, subject_id)
  where folder_type = 'entity' and deleted_at is null
do update set parent_id = excluded.parent_id, name = excluded.name;

create or replace function private.register_file_link_from_storage_object(
  p_bucket text,
  p_path text,
  p_subject_type text,
  p_subject_id uuid,
  p_relation_type text,
  p_sort_order integer,
  p_file_name text default null,
  p_mime_type text default null,
  p_size_bytes bigint default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_folder_id uuid;
  v_file_id uuid;
  v_object_size bigint;
  v_object_mime_type text;
  v_owner_id uuid;
  v_file_name text;
  v_mime_type text;
begin
  select folder.id into v_folder_id
  from public.file_folders folder
  where folder.folder_type = 'entity'
    and folder.subject_type = p_subject_type
    and folder.subject_id = p_subject_id
    and folder.deleted_at is null;

  if v_folder_id is null then
    raise exception 'File entity folder does not exist for % %',
      p_subject_type, p_subject_id
      using errcode = '23514';
  end if;

  select
    case when coalesce(object.metadata ->> 'size', '') ~ '^[0-9]+$'
      then (object.metadata ->> 'size')::bigint else null end,
    nullif(object.metadata ->> 'mimetype', ''),
    nullif(object.owner_id::text, '')::uuid
  into v_object_size, v_object_mime_type, v_owner_id
  from storage.objects object
  where object.bucket_id = p_bucket
    and object.name = p_path
  limit 1;

  v_file_name := coalesce(
    nullif(btrim(p_file_name), ''),
    nullif(regexp_replace(p_path, '^.*/', ''), ''),
    'Tệp đính kèm'
  );
  v_mime_type := coalesce(
    nullif(btrim(p_mime_type), ''),
    v_object_mime_type,
    case lower(split_part(v_file_name, '.', -1))
      when 'png' then 'image/png'
      when 'jpg' then 'image/jpeg'
      when 'jpeg' then 'image/jpeg'
      when 'webp' then 'image/webp'
      when 'pdf' then 'application/pdf'
      when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      when 'xls' then 'application/vnd.ms-excel'
      when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      when 'doc' then 'application/msword'
      else 'application/octet-stream'
    end
  );

  insert into public.files (
    folder_id, storage_bucket, storage_path, file_name, mime_type,
    size_bytes, uploaded_by
  ) values (
    v_folder_id, p_bucket, p_path, v_file_name, v_mime_type,
    case when p_size_bytes > 0 then p_size_bytes
      else coalesce(v_object_size, 0) end,
    coalesce(auth.uid(), v_owner_id)
  )
  on conflict (storage_bucket, storage_path)
  do update set
    folder_id = excluded.folder_id,
    file_name = excluded.file_name,
    mime_type = excluded.mime_type,
    size_bytes = case when excluded.size_bytes > 0
      then excluded.size_bytes else public.files.size_bytes end,
    uploaded_by = coalesce(excluded.uploaded_by, public.files.uploaded_by)
  returning id into v_file_id;

  insert into public.file_links (
    file_id, subject_type, subject_id, relation_type, sort_order, created_by
  ) values (
    v_file_id, p_subject_type, p_subject_id, p_relation_type,
    greatest(coalesce(p_sort_order, 0), 0), auth.uid()
  )
  on conflict (file_id, subject_type, subject_id, relation_type)
  do update set sort_order = excluded.sort_order;

  return v_file_id;
end;
$$;

revoke all on function private.register_file_link_from_storage_object(
  text, text, text, uuid, text, integer, text, text, bigint
) from public, anon, authenticated;

create or replace function private.remove_file_link_from_storage_object(
  p_bucket text,
  p_path text,
  p_subject_type text,
  p_subject_id uuid,
  p_relation_type text
)
returns void
language sql
security definer
set search_path = ''
as $$
  with removed as (
    delete from public.file_links link
    using public.files file
    where link.file_id = file.id
      and file.storage_bucket = p_bucket
      and file.storage_path = p_path
      and link.subject_type = p_subject_type
      and link.subject_id = p_subject_id
      and link.relation_type = p_relation_type
    returning link.file_id
  )
  delete from public.files file
  using removed
  where file.id = removed.file_id
    and not exists (
      select 1 from public.file_links link where link.file_id = file.id
    );
$$;

revoke all on function private.remove_file_link_from_storage_object(
  text, text, text, uuid, text
) from public, anon, authenticated;

create or replace function private.sync_material_image_file_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bucket text;
  v_path text;
  v_subject_id uuid;
  v_sort_order integer;
begin
  if tg_op <> 'INSERT' then
    v_bucket := old.storage_bucket;
    v_path := old.storage_path;
    v_subject_id := old.material_id;
    if v_bucket is not null and v_path is not null then
      perform private.remove_file_link_from_storage_object(
        v_bucket, v_path, 'material', v_subject_id, 'image'
      );
    end if;
  end if;

  if tg_op <> 'DELETE' then
    if new.storage_bucket is not null and new.storage_path is not null then
      perform private.register_file_link_from_storage_object(
        new.storage_bucket, new.storage_path, 'material', new.material_id,
        'image', new.sort_order
      );
    end if;
    return new;
  end if;

  return old;
end;
$$;

revoke all on function private.sync_material_image_file_record()
  from public, anon, authenticated;

drop trigger if exists material_images_sync_file_record on public.material_images;
create trigger material_images_sync_file_record
after insert or update or delete on public.material_images
for each row execute function private.sync_material_image_file_record();

create or replace function private.sync_material_model_image_file_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' and old.storage_path is not null then
    perform private.remove_file_link_from_storage_object(
      'material-model-images', old.storage_path,
      'material_model', old.model_id, 'image'
    );
  end if;

  if tg_op <> 'DELETE' and new.storage_path is not null then
    perform private.register_file_link_from_storage_object(
      'material-model-images', new.storage_path,
      'material_model', new.model_id, 'image', new.sort_order
    );
    return new;
  end if;

  return old;
end;
$$;

revoke all on function private.sync_material_model_image_file_record()
  from public, anon, authenticated;

drop trigger if exists material_model_images_sync_file_record
  on public.material_model_images;
create trigger material_model_images_sync_file_record
after insert or update or delete on public.material_model_images
for each row execute function private.sync_material_model_image_file_record();

create or replace function private.sync_handover_attachment_file_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_folder_id uuid;
begin
  v_folder_id := private.ensure_file_entity_folder(
    'material_handover', new.id, new.code
  );

  with removed as (
    delete from public.file_links link
    where link.subject_type = 'material_handover'
      and link.subject_id = new.id
      and link.relation_type = 'attachment'
      and not exists (
        select 1
        from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb))
          with ordinality attachment(value, position)
        where coalesce(
          nullif(attachment.value ->> 'fileId', ''),
          nullif(attachment.value ->> 'id', '')
        )::uuid = link.file_id
      )
    returning link.file_id
  )
  update public.files file
  set folder_id = case when exists (
      select 1 from public.file_links link where link.file_id = file.id
    ) then file.folder_id else null end
  from removed
  where file.id = removed.file_id;

  insert into public.file_links (
    file_id, subject_type, subject_id, relation_type, sort_order, created_by
  )
  select file.id, 'material_handover', new.id, 'attachment',
    greatest(attachment.position::integer - 1, 0), coalesce(auth.uid(), new.created_by)
  from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb))
    with ordinality attachment(value, position)
  join public.files file
    on file.id = coalesce(
      nullif(attachment.value ->> 'fileId', ''),
      nullif(attachment.value ->> 'id', '')
    )::uuid
  on conflict (file_id, subject_type, subject_id, relation_type)
  do update set sort_order = excluded.sort_order;

  update public.files file
  set folder_id = v_folder_id
  where file.id in (
    select coalesce(
      nullif(attachment.value ->> 'fileId', ''),
      nullif(attachment.value ->> 'id', '')
    )::uuid
    from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb))
      attachment(value)
  );

  return new;
end;
$$;

revoke all on function private.sync_handover_attachment_file_links()
  from public, anon, authenticated;

drop trigger if exists material_handovers_sync_attachment_file_links
  on public.material_handovers;
create trigger material_handovers_sync_attachment_file_links
after insert or update of attachments on public.material_handovers
for each row execute function private.sync_handover_attachment_file_links();

create or replace function private.sync_safety_inspection_attachment_file_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_folder_id uuid;
  v_attachment record;
begin
  v_folder_id := private.ensure_file_entity_folder(
    'material_safety_inspection', new.id,
    concat_ws(
      ' · ',
      nullif(btrim(new.inspection_type_name_snapshot), ''),
      to_char(new.inspected_at at time zone 'UTC', 'YYYY-MM-DD')
    )
  );

  for v_attachment in
    select file.storage_path
    from public.file_links link
    join public.files file on file.id = link.file_id
    where link.subject_type = 'material_safety_inspection'
      and link.subject_id = new.id
      and link.relation_type = 'attachment'
      and not exists (
        select 1
        from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb))
          attachment(value)
        where attachment.value ->> 'storagePath' = file.storage_path
      )
  loop
    perform private.remove_file_link_from_storage_object(
      'material-safety-inspections', v_attachment.storage_path,
      'material_safety_inspection', new.id, 'attachment'
    );
  end loop;

  for v_attachment in
    select
      attachment.value ->> 'storagePath' as storage_path,
      attachment.value ->> 'fileName' as file_name,
      attachment.value ->> 'mimeType' as mime_type,
      case when coalesce(attachment.value ->> 'sizeBytes', '') ~ '^[0-9]+$'
        then (attachment.value ->> 'sizeBytes')::bigint else null end as size_bytes,
      attachment.position::integer - 1 as sort_order
    from jsonb_array_elements(coalesce(new.attachments, '[]'::jsonb))
      with ordinality attachment(value, position)
    where nullif(attachment.value ->> 'storagePath', '') is not null
  loop
    perform private.register_file_link_from_storage_object(
      'material-safety-inspections', v_attachment.storage_path,
      'material_safety_inspection', new.id, 'attachment',
      greatest(v_attachment.sort_order, 0), v_attachment.file_name,
      v_attachment.mime_type, v_attachment.size_bytes
    );
  end loop;

  return new;
end;
$$;

revoke all on function private.sync_safety_inspection_attachment_file_links()
  from public, anon, authenticated;

drop trigger if exists material_safety_inspections_sync_attachment_file_links
  on public.material_safety_inspections;
create trigger material_safety_inspections_sync_attachment_file_links
after insert or update of attachments on public.material_safety_inspections
for each row execute function private.sync_safety_inspection_attachment_file_links();

-- Backfill associations for existing material groups, photos, models and slips.
update public.files file
set folder_id = folder.id
from public.file_links link
join public.file_folders folder
  on folder.folder_type = 'entity'
 and folder.subject_type = link.subject_type
 and folder.subject_id = link.subject_id
 and folder.deleted_at is null
where file.id = link.file_id
  and file.folder_id is null;

do $$
declare
  v_image record;
  v_attachment record;
begin
  for v_image in
    select material_id, storage_bucket, storage_path, sort_order
    from public.material_images
    where storage_bucket is not null and storage_path is not null
  loop
    perform private.register_file_link_from_storage_object(
      v_image.storage_bucket, v_image.storage_path, 'material',
      v_image.material_id, 'image', v_image.sort_order
    );
  end loop;

  for v_image in
    select model_id, storage_path, sort_order
    from public.material_model_images
    where storage_path is not null
  loop
    perform private.register_file_link_from_storage_object(
      'material-model-images', v_image.storage_path, 'material_model',
      v_image.model_id, 'image', v_image.sort_order
    );
  end loop;

  for v_attachment in
    select inspection.id as inspection_id,
      attachment.value ->> 'storagePath' as storage_path,
      attachment.value ->> 'fileName' as file_name,
      attachment.value ->> 'mimeType' as mime_type,
      case when coalesce(attachment.value ->> 'sizeBytes', '') ~ '^[0-9]+$'
        then (attachment.value ->> 'sizeBytes')::bigint else null end as size_bytes,
      attachment.position::integer - 1 as sort_order
    from public.material_safety_inspections inspection
    cross join lateral jsonb_array_elements(
      coalesce(inspection.attachments, '[]'::jsonb)
    ) with ordinality attachment(value, position)
    where nullif(attachment.value ->> 'storagePath', '') is not null
  loop
    perform private.register_file_link_from_storage_object(
      'material-safety-inspections', v_attachment.storage_path,
      'material_safety_inspection', v_attachment.inspection_id,
      'attachment', greatest(v_attachment.sort_order, 0),
      v_attachment.file_name, v_attachment.mime_type, v_attachment.size_bytes
    );
  end loop;

  for v_attachment in
    select handover.id as handover_id, handover.created_by,
      attachment.value, attachment.position
    from public.material_handovers handover
    cross join lateral jsonb_array_elements(
      coalesce(handover.attachments, '[]'::jsonb)
    ) with ordinality attachment(value, position)
  loop
    update public.files file
    set folder_id = folder.id
    from public.file_folders folder
    where folder.folder_type = 'entity'
      and folder.subject_type = 'material_handover'
      and folder.subject_id = v_attachment.handover_id
      and folder.deleted_at is null
      and file.id = coalesce(
        nullif(v_attachment.value ->> 'fileId', ''),
        nullif(v_attachment.value ->> 'id', '')
      )::uuid;

    insert into public.file_links (
      file_id, subject_type, subject_id, relation_type, sort_order, created_by
    )
    select file.id, 'material_handover', v_attachment.handover_id,
      'attachment', greatest(v_attachment.position::integer - 1, 0),
      v_attachment.created_by
    from public.files file
    where file.id = coalesce(
      nullif(v_attachment.value ->> 'fileId', ''),
      nullif(v_attachment.value ->> 'id', '')
    )::uuid
    on conflict (file_id, subject_type, subject_id, relation_type)
    do update set sort_order = excluded.sort_order;
  end loop;
end;
$$;

-- File-manager viewers can preview the registered photos and inspection files.
drop policy if exists material_images_storage_select on storage.objects;
create policy material_images_storage_select
on storage.objects for select to authenticated
using (
  bucket_id = 'material-images'
  and (
    exists (
      select 1
      from public.material_images image
      join public.materials material on material.id = image.material_id
      where image.storage_bucket = storage.objects.bucket_id
        and image.storage_path = storage.objects.name
        and public.can_view_material_current(material.id)
    )
    or (
      public.has_permission('files:file_manager:view')
      and exists (
        select 1 from public.files file
        where file.storage_bucket = storage.objects.bucket_id
          and file.storage_path = storage.objects.name
          and file.status = 'active'
      )
    )
  )
);

drop policy if exists material_safety_inspection_files_select
  on storage.objects;
create policy material_safety_inspection_files_select
on storage.objects for select to authenticated
using (
  bucket_id = 'material-safety-inspections'
  and (
    exists (
      select 1 from public.materials material
      where material.id::text = (storage.foldername(name))[1]
        and public.can_view_material_current(material.id)
    )
    or (
      public.has_permission('files:file_manager:view')
      and exists (
        select 1 from public.files file
        where file.storage_bucket = storage.objects.bucket_id
          and file.storage_path = storage.objects.name
          and file.status = 'active'
      )
    )
  )
);

notify pgrst, 'reload schema';
