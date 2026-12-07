do $$
declare
  v_template_root_id uuid;
  v_legacy_folder_id uuid;
begin
  select folder.id into v_template_root_id
  from public.file_folders folder
  where folder.folder_type = 'custom'
    and folder.parent_id is null
    and folder.name = 'Biểu mẫu Excel'
    and folder.deleted_at is null
  limit 1;

  if v_template_root_id is null then
    return;
  end if;

  select folder.id into v_legacy_folder_id
  from public.file_folders folder
  where folder.folder_type = 'custom'
    and folder.parent_id = v_template_root_id
    and folder.name = 'Nhập vật tư'
    and folder.deleted_at is null
  limit 1;

  if v_legacy_folder_id is not null then
    update public.file_folders
    set name = 'Nhập thiết bị'
    where id = v_legacy_folder_id;
  end if;
end;
$$;
