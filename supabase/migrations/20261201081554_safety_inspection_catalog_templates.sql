-- Inspection type rows are identified by their UUID and only need a display name.
alter table public.material_safety_inspection_types
  drop constraint material_safety_inspection_types_code_not_blank;

drop index public.material_safety_inspection_types_code_unique_idx;

alter table public.material_safety_inspection_types
  drop column code;

-- Restore the original template name as the canonical name for each full template.
update public.material_safety_inspection_templates as template
set legacy_name = coalesce(
  nullif(btrim(template.legacy_name), ''),
  nullif(btrim(type.name), ''),
  'Mẫu kiểm định ' || left(template.id::text, 8)
)
from public.material_safety_inspection_types as type
where template.inspection_type_id = type.id
  and nullif(btrim(template.legacy_name), '') is null;

update public.material_safety_inspection_templates as template
set legacy_name = 'Mẫu kiểm định ' || left(template.id::text, 8)
where nullif(btrim(template.legacy_name), '') is null;

alter table public.material_safety_inspection_templates
  rename column legacy_name to name;

alter table public.material_safety_inspection_templates
  alter column name set not null,
  add constraint material_safety_inspection_templates_name_nonblank
    check (length(btrim(name)) > 0);

create index material_safety_inspection_templates_name_idx
  on public.material_safety_inspection_templates
    (lower(name) collate "vi-x-icu", id);
