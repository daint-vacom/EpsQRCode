-- Shared, reusable checklist content. Applying a template copies the checklist
-- into a safety-inspection configuration; there is intentionally no FK/link.
create table public.material_safety_inspection_checklist_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  description text,
  checklist jsonb not null check (
    checklist <> '[]'::jsonb
    and private.safety_inspection_checklist_is_valid(checklist)
  ),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index material_safety_inspection_checklist_templates_name_idx
  on public.material_safety_inspection_checklist_templates
    (lower(name) collate "vi-x-icu", id);

alter table public.material_safety_inspection_checklist_templates
  enable row level security;
revoke all on public.material_safety_inspection_checklist_templates
  from anon, public;
grant select, insert, update, delete
  on public.material_safety_inspection_checklist_templates to authenticated;

create policy material_safety_inspection_checklist_templates_view
on public.material_safety_inspection_checklist_templates for select to authenticated
using (
  public.has_permission('materials:material:view')
  or public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:view')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:view')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:view')
  or public.has_permission('materials:receipt:manage')
);

create policy material_safety_inspection_checklist_templates_manage
on public.material_safety_inspection_checklist_templates for all to authenticated
using (
  public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:manage')
)
with check (
  public.has_permission('materials:material:manage')
  or public.has_permission('material_catalog:material_group:manage')
  or public.has_permission('material_catalog:material_model:manage')
  or public.has_permission('materials:receipt:manage')
);

create trigger material_safety_inspection_checklist_templates_updated_at
before update on public.material_safety_inspection_checklist_templates
for each row execute function public.set_epsqrcode_updated_at();
