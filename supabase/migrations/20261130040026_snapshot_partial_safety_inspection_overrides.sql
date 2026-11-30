with recursive config_targets as (
  select config.ctid as row_id,
    config.scope_kind,
    config.scope_id,
    config.type_id,
    case
      when config.scope_kind = 'group' then config.scope_id
      when config.scope_kind = 'model' then model.group_id
      else material_model.group_id
    end as group_id,
    case
      when config.scope_kind = 'model' then config.scope_id
      when config.scope_kind = 'material' then material.model_id
      else null
    end as model_id
  from public.material_safety_inspection_type_configs config
  left join public.material_models model
    on config.scope_kind = 'model' and model.id = config.scope_id
  left join public.materials material
    on config.scope_kind = 'material' and material.id = config.scope_id
  left join public.material_models material_model
    on material_model.id = material.model_id
), group_chain(row_id, type_id, id, distance) as (
  select target.row_id, target.type_id, target.group_id, 0
  from config_targets target
  where target.group_id is not null
  union all
  select chain.row_id, chain.type_id, parent.id, chain.distance + 1
  from group_chain chain
  join public.material_groups child on child.id = chain.id
  join public.material_groups parent on parent.id = child.parent_id
), sources as (
  select target.row_id, config.*, 300 as priority
  from config_targets target
  join public.material_safety_inspection_type_configs config
    on config.ctid = target.row_id
  union all
  select target.row_id, config.*, 200 as priority
  from config_targets target
  join public.material_safety_inspection_type_configs config
    on target.scope_kind = 'material'
    and config.scope_kind = 'model'
    and config.scope_id = target.model_id
    and config.type_id = target.type_id
  union all
  select chain.row_id, config.*, 100 - chain.distance as priority
  from group_chain chain
  join public.material_safety_inspection_type_configs config
    on config.scope_kind = 'group'
    and config.scope_id = chain.id
    and config.type_id = chain.type_id
), partial_overrides as (
  select target.row_id, target.type_id
  from config_targets target
  join public.material_safety_inspection_type_configs direct
    on direct.ctid = target.row_id
  where direct.name_override is not null
    or direct.checklist is not null
    or direct.interval_value is not null
    or direct.interval_unit is not null
    or direct.enabled is not null
)
update public.material_safety_inspection_type_configs target
set name_override = coalesce(
      target.name_override,
      (select source.name_override from sources source
       where source.row_id = partial.row_id and source.name_override is not null
       order by source.priority desc limit 1),
      type_row.name
    ),
    checklist = case
      when target.scope_kind = 'model' and target.checklist_mode = 'append' then
        coalesce((select source.checklist from sources source
          where source.row_id = partial.row_id and source.scope_kind = 'group'
            and source.checklist is not null
          order by source.priority desc limit 1), '[]'::jsonb)
        || coalesce(target.checklist, '[]'::jsonb)
      else coalesce(
        target.checklist,
        (select source.checklist from sources source
         where source.row_id = partial.row_id and source.checklist is not null
         order by source.priority desc limit 1),
        '[]'::jsonb
      )
    end,
    checklist_mode = 'replace',
    interval_value = coalesce(
      target.interval_value,
      (select source.interval_value from sources source
       where source.row_id = partial.row_id and source.interval_value is not null
       order by source.priority desc limit 1),
      1
    ),
    interval_unit = coalesce(
      target.interval_unit,
      (select source.interval_unit from sources source
       where source.row_id = partial.row_id and source.interval_unit is not null
       order by source.priority desc limit 1),
      'month'
    ),
    enabled = coalesce(
      target.enabled,
      (select source.enabled from sources source
       where source.row_id = partial.row_id and source.enabled is not null
       order by source.priority desc limit 1),
      true
    ),
    updated_at = timezone('utc', now())
from partial_overrides partial
join public.material_safety_inspection_types type_row
  on type_row.id = partial.type_id
where target.ctid = partial.row_id;
