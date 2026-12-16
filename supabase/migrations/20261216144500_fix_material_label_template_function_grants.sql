-- Grant execute on helper functions invoked by security-invoker label template RPCs.

grant execute on function private.material_label_template_json(public.material_label_templates)
  to authenticated;

grant execute on function private.normalize_material_asset_type(text)
  to authenticated;

grant execute on function private.normalize_material_asset_type_array(jsonb)
  to authenticated;

notify pgrst, 'reload schema';
