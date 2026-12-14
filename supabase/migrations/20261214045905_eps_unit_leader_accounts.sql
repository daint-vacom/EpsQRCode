-- Link the EPS unit test accounts to their corresponding synthetic EPS
-- departments and grant the highest permissions supported at department scope.

do $$
declare
  target_count integer;
  department_count integer;
begin
  with targets(email, department_code) as (
    values
      ('bld@gmail.com', 'P00'),
      ('p.hc-ld@gmail.com', 'P01'),
      ('p.tc-kt@gmail.com', 'P02'),
      ('p.kh-vt@gmail.com', 'P03'),
      ('p.kt-at@gmail.com', 'P04'),
      ('p.kt-dg@gmail.com', 'P05'),
      ('p.kd@gmail.com', 'P06'),
      ('pxgc-ph@gmail.com', 'P07'),
      ('pxscd-pm@gmail.com', 'P08'),
      ('pxscc-pm@gmail.com', 'P09'),
      ('pxscd-vt@gmail.com', 'P10'),
      ('pxscc-vt@gmail.com', 'P11'),
      ('pxscd-md@gmail.com', 'P12'),
      ('pxscc-md@gmail.com', 'P13')
  )
  select count(*) into target_count
  from targets
  join auth.users auth_user on lower(auth_user.email) = targets.email
  join public.user_profiles profile on profile.id = auth_user.id
  where profile.status = 'active';

  select count(*) into department_count
  from private.fake_eps_departments department
  where department.code in (
    'P00', 'P01', 'P02', 'P03', 'P04', 'P05', 'P06',
    'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13'
  ) and department.is_active;

  if target_count <> 14 or department_count <> 14 then
    raise exception 'Expected 14 active EPS unit accounts and departments; found % accounts and % departments',
      target_count, department_count;
  end if;
end;
$$;

with targets(email, department_code) as (
  values
    ('bld@gmail.com', 'P00'),
    ('p.hc-ld@gmail.com', 'P01'),
    ('p.tc-kt@gmail.com', 'P02'),
    ('p.kh-vt@gmail.com', 'P03'),
    ('p.kt-at@gmail.com', 'P04'),
    ('p.kt-dg@gmail.com', 'P05'),
    ('p.kd@gmail.com', 'P06'),
    ('pxgc-ph@gmail.com', 'P07'),
    ('pxscd-pm@gmail.com', 'P08'),
    ('pxscc-pm@gmail.com', 'P09'),
    ('pxscd-vt@gmail.com', 'P10'),
    ('pxscc-vt@gmail.com', 'P11'),
    ('pxscd-md@gmail.com', 'P12'),
    ('pxscc-md@gmail.com', 'P13')
)
insert into private.fake_eps_employees (
  id, employee_code, first_name, last_name, email, department_id, team_id, employment_status
)
select
  'EPS-TEST-UNIT-' || targets.department_code,
  'TEST-UNIT-' || targets.department_code,
  'Lãnh đạo đơn vị',
  targets.department_code,
  targets.email,
  department.id,
  null,
  'active'
from targets
join private.fake_eps_departments department
  on department.code = targets.department_code
on conflict (id) do nothing;

insert into public.roles (
  code, name, description, is_system, is_active, color, sort_order,
  customer_assignable, grant_all_permissions
)
values (
  'EPS_UNIT_LEADER',
  'Lãnh đạo đơn vị',
  'Quản lý cao nhất vật tư, bàn giao và đơn vị trong phạm vi phòng hoặc phân xưởng EPS; kho và phiếu nhập chỉ áp dụng tại kho được phân công.',
  false,
  true,
  'blue',
  50,
  false,
  false
)
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  is_active = true,
  updated_at = timezone('utc', now());

insert into public.role_permissions (role_id, permission_code, scope)
select
  role_record.id,
  definition.code,
  case
    when 'department' = any(definition.scope_options) then 'department'
    when 'assigned_warehouses' = any(definition.scope_options) then 'assigned_warehouses'
  end
from public.roles role_record
cross join public.permission_definitions definition
where role_record.code = 'EPS_UNIT_LEADER'
  and definition.module_code = 'materials'
  and definition.is_active
  and cardinality(definition.scope_options) > 0
  and (
    'department' = any(definition.scope_options)
    or 'assigned_warehouses' = any(definition.scope_options)
  )
on conflict (role_id, permission_code) do update set
  scope = excluded.scope;

with targets(email, department_code) as (
  values
    ('bld@gmail.com', 'P00'),
    ('p.hc-ld@gmail.com', 'P01'),
    ('p.tc-kt@gmail.com', 'P02'),
    ('p.kh-vt@gmail.com', 'P03'),
    ('p.kt-at@gmail.com', 'P04'),
    ('p.kt-dg@gmail.com', 'P05'),
    ('p.kd@gmail.com', 'P06'),
    ('pxgc-ph@gmail.com', 'P07'),
    ('pxscd-pm@gmail.com', 'P08'),
    ('pxscc-pm@gmail.com', 'P09'),
    ('pxscd-vt@gmail.com', 'P10'),
    ('pxscc-vt@gmail.com', 'P11'),
    ('pxscd-md@gmail.com', 'P12'),
    ('pxscc-md@gmail.com', 'P13')
)
update public.user_profiles profile
set account_type = 'eps',
    eps_employee_id = 'EPS-TEST-UNIT-' || targets.department_code,
    external_organization_id = null
from targets
join auth.users auth_user on lower(auth_user.email) = targets.email
join private.fake_eps_departments department
  on department.code = targets.department_code and department.is_active
join private.fake_eps_employees employee
  on employee.id = 'EPS-TEST-UNIT-' || targets.department_code
 and employee.department_id = department.id
where profile.id = auth_user.id
  and profile.status = 'active';

with targets(email) as (
  values
    ('bld@gmail.com'),
    ('p.hc-ld@gmail.com'),
    ('p.tc-kt@gmail.com'),
    ('p.kh-vt@gmail.com'),
    ('p.kt-at@gmail.com'),
    ('p.kt-dg@gmail.com'),
    ('p.kd@gmail.com'),
    ('pxgc-ph@gmail.com'),
    ('pxscd-pm@gmail.com'),
    ('pxscc-pm@gmail.com'),
    ('pxscd-vt@gmail.com'),
    ('pxscc-vt@gmail.com'),
    ('pxscd-md@gmail.com'),
    ('pxscc-md@gmail.com')
)
insert into public.user_roles (user_id, role_id)
select auth_user.id, role_record.id
from targets
join auth.users auth_user on lower(auth_user.email) = targets.email
join public.user_profiles profile on profile.id = auth_user.id
join public.roles role_record on role_record.code = 'EPS_UNIT_LEADER' and role_record.is_active
where profile.account_type = 'eps'
  and profile.eps_employee_id = 'EPS-TEST-UNIT-' || (
    select department.code
    from private.fake_eps_employees employee
    join private.fake_eps_departments department on department.id = employee.department_id
    where employee.id = profile.eps_employee_id
  )
on conflict (user_id, role_id) do nothing;
