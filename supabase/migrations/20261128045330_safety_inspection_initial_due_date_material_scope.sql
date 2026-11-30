-- The initial due date belongs to a physical material, not its group or model.
-- Legacy group/model starts_on values remain stored but no longer affect material schedules.
create or replace function private.effective_material_safety_inspection_types(
  p_material_id uuid
)
returns table (
  type_id uuid,
  name text,
  checklist jsonb,
  interval_value integer,
  interval_unit text,
  enabled boolean,
  starts_on date,
  source_kind text,
  source_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  with recursive target as (
    select material.id as material_id, material.model_id, model.group_id
    from public.materials material
    join public.material_models model on model.id = material.model_id
    where material.id = p_material_id
  ), group_chain(id, priority) as (
    select target.group_id, 0 from target where target.group_id is not null
    union all
    select parent.id, group_chain.priority - 1
    from group_chain
    join public.material_groups child on child.id = group_chain.id
    join public.material_groups parent on parent.id = child.parent_id
  ), scoped as (
    select config.*, group_chain.priority
    from group_chain
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'group' and config.scope_id = group_chain.id
    union all
    select config.*, 2 as priority
    from target
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'model' and config.scope_id = target.model_id
    union all
    select config.*, 3 as priority
    from target
    join public.material_safety_inspection_type_configs config
      on config.scope_kind = 'material' and config.scope_id = target.material_id
  ), type_ids as (
    select distinct scoped.type_id from scoped
  )
  select type_ids.type_id,
    coalesce((select config.name_override from scoped config
      where config.type_id = type_ids.type_id and config.name_override is not null
      order by config.priority desc limit 1), type_row.name),
    (select case
        when config.checklist_mode = 'append' and config.scope_kind = 'model' then
          coalesce((select parent_config.checklist from scoped parent_config
            where parent_config.type_id = config.type_id
              and parent_config.scope_kind = 'group'
              and parent_config.checklist is not null
            order by parent_config.priority desc limit 1), '[]'::jsonb)
          || config.checklist
        else config.checklist
      end from scoped config
      where config.type_id = type_ids.type_id and config.checklist is not null
      order by config.priority desc limit 1),
    (select config.interval_value from scoped config
      where config.type_id = type_ids.type_id and config.interval_value is not null
      order by config.priority desc limit 1),
    (select config.interval_unit from scoped config
      where config.type_id = type_ids.type_id and config.interval_unit is not null
      order by config.priority desc limit 1),
    coalesce((select config.enabled from scoped config
      where config.type_id = type_ids.type_id and config.enabled is not null
      order by config.priority desc limit 1), false),
    (select config.starts_on from scoped config
      where config.type_id = type_ids.type_id
        and config.scope_kind = 'material' and config.starts_on is not null
      order by config.priority desc limit 1),
    (select config.scope_kind from scoped config
      where config.type_id = type_ids.type_id
      order by config.priority desc limit 1),
    (select config.scope_id from scoped config
      where config.type_id = type_ids.type_id
      order by config.priority desc limit 1)
  from type_ids
  join public.material_safety_inspection_types type_row
    on type_row.id = type_ids.type_id
  where type_row.archived_at is null
$$;

revoke all on function private.effective_material_safety_inspection_types(uuid)
  from public, anon, authenticated;
