-- Materials referenced by a handover are readable to users who can already
-- read that handover, even when they are outside the material owner's scope.
create or replace function public.can_view_material_current(
  target_material_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.materials material
    where material.id = target_material_id
      and (
        public.has_scoped_permission(
          'materials:material:view',
          coalesce(
            material.owner_party_id,
            nullif(material.owner_snapshot->>'scopePartyId', '')::uuid
          )
        )
        or (
          material.status = 'loaned'
          and public.has_scoped_permission(
            'materials:material:view',
            coalesce(
              material.borrower_party_id,
              nullif(material.borrower_snapshot->>'scopePartyId', '')::uuid
            )
          )
        )
        or exists (
          select 1
          from public.material_handover_items handover_item
          where handover_item.material_id = material.id
            and public.can_view_handover(handover_item.handover_id)
        )
      )
  );
$function$;
