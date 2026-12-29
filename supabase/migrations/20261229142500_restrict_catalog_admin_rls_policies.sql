-- Align RLS policies with catalog-admin-only access for organization catalog pages
-- while keeping SELECT available to form pickers and print/inspection workflows.
-- 1. Allow material_catalog:material_model:manage to view material_label_templates
--    so catalog admins without materials:material:view can open /mau-tem-nhan.
-- 2. Restrict direct INSERT/UPDATE/DELETE on material_safety_inspection_templates
--    and INSERT/UPDATE on material_safety_inspection_types to catalog admins
--    (material_catalog:material_group:manage or material_catalog:material_model:manage).
--    Equipment-level config writes continue through the security-definer RPC
--    public.save_material_safety_inspection_type_config_with_catalog.

drop policy if exists material_label_templates_view on public.material_label_templates;
create policy material_label_templates_view
on public.material_label_templates for select to authenticated
using (
  public.has_permission('materials:material:view')
  or public.has_permission('material_catalog:material_group:view')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

drop policy if exists material_safety_inspection_checklist_templates_manage
  on public.material_safety_inspection_templates;
drop policy if exists material_safety_inspection_templates_insert
  on public.material_safety_inspection_templates;
drop policy if exists material_safety_inspection_templates_update
  on public.material_safety_inspection_templates;
drop policy if exists material_safety_inspection_templates_delete
  on public.material_safety_inspection_templates;

create policy material_safety_inspection_templates_insert
on public.material_safety_inspection_templates for insert to authenticated
with check (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

create policy material_safety_inspection_templates_update
on public.material_safety_inspection_templates for update to authenticated
using (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
)
with check (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

create policy material_safety_inspection_templates_delete
on public.material_safety_inspection_templates for delete to authenticated
using (
  public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
);

drop policy if exists material_safety_inspection_types_insert_with_permission
  on public.material_safety_inspection_types;
drop policy if exists material_safety_inspection_types_update_with_permission
  on public.material_safety_inspection_types;

create policy material_safety_inspection_types_insert_with_permission
on public.material_safety_inspection_types for insert to authenticated
with check (
  catalog_type_id is null
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
);

create policy material_safety_inspection_types_update_with_permission
on public.material_safety_inspection_types for update to authenticated
using (
  catalog_type_id is null
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
)
with check (
  catalog_type_id is null
  and (
    public.has_permission('material_catalog:material_group:manage')
    or public.has_permission('material_catalog:material_model:manage')
  )
);
