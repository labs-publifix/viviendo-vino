-- Bajas desde el panel (1 dic 2026): suspender, dar de baja o eliminar un aliado, y eliminar un vino.
-- - Suspender (ya existía): aliados.activo = false. Deja de verse en la tienda; se reactiva cuando se quiera.
-- - Dar de baja: además se marca baja_at, se cierra el acceso de su gente y se ocultan sus vinos y kits. Su historial
--   (pedidos, pagos, transferencias) se conserva.
-- - Eliminar: borra al aliado y todo lo suyo, solo si nunca tuvo pedidos ni transferencias.
-- - Eliminar un vino: solo si nunca se vendió ni se apartó y no está en un kit prearmado; si no, se oculta.
-- Solo el servidor (secret key) puede ejecutar estas funciones. Se puede correr más de una vez.

alter table public.aliados add column if not exists baja_at timestamptz;

create or replace function public.admin_eliminar_aliado(p_aliado uuid) returns void
language plpgsql as $$
begin
  perform 1 from public.aliados where id = p_aliado for update;
  if not found then
    raise exception 'no_existe';
  end if;
  if exists (select 1 from public.pedidos where aliado_id = p_aliado) then
    raise exception 'tiene_pedidos';
  end if;
  if exists (select 1 from public.transferencias where aliado_id = p_aliado) then
    raise exception 'tiene_transferencias';
  end if;
  delete from public.kits_prearmados where aliado_id = p_aliado; -- sus botellas se borran en cascada
  delete from public.wine_profiles where slug in (select slug from public.productos where aliado_id = p_aliado);
  delete from public.productos where aliado_id = p_aliado; -- sus movimientos de inventario, en cascada
  delete from public.admin_usuarios where aliado_id = p_aliado; -- sus sesiones, en cascada
  delete from public.aliados where id = p_aliado; -- configuración, datos privados, grupos y reglas, en cascada
end $$;
revoke all on function public.admin_eliminar_aliado(uuid) from public, anon, authenticated;
grant execute on function public.admin_eliminar_aliado(uuid) to service_role;

create or replace function public.admin_eliminar_producto(p_producto uuid) returns text
language plpgsql as $$
declare
  v_slug text;
begin
  select slug into v_slug from public.productos where id = p_producto for update;
  if v_slug is null then
    raise exception 'no_existe';
  end if;
  if exists (select 1 from public.pedido_items where producto_id = p_producto) then
    raise exception 'tiene_ventas';
  end if;
  if exists (select 1 from public.kits_prearmados_items where producto_id = p_producto) then
    raise exception 'en_kit';
  end if;
  delete from public.wine_profiles where slug = v_slug;
  delete from public.productos where id = p_producto;
  return v_slug;
end $$;
revoke all on function public.admin_eliminar_producto(uuid) from public, anon, authenticated;
grant execute on function public.admin_eliminar_producto(uuid) to service_role;
