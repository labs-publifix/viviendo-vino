-- 23 dic 2026. 1) Kits prearmados desde 2 botellas (antes eran exactamente 6), hasta 24, el tope por compra.
-- 2) Calificación del vino (de 1 a 100 puntos) y quién la otorga; los dos campos son opcionales.
-- Se puede correr más de una vez. No cambia los kits ni los vinos que ya existen.

alter table public.kits_prearmados_items drop constraint if exists kits_prearmados_items_cantidad_check;
alter table public.kits_prearmados_items add constraint kits_prearmados_items_cantidad_check check (cantidad between 1 and 24);

create or replace function public.validar_kit_prearmado() returns trigger
language plpgsql as $$
declare
  k uuid := coalesce(new.kit_id, old.kit_id);
  v_aliado uuid;
  total integer;
  ajenos integer;
begin
  select aliado_id into v_aliado from public.kits_prearmados where id = k;
  if not found then
    return null; -- el kit se borró completo
  end if;
  select coalesce(sum(i.cantidad), 0), count(*) filter (where p.aliado_id <> v_aliado)
    into total, ajenos
    from public.kits_prearmados_items i join public.productos p on p.id = i.producto_id
    where i.kit_id = k;
  if total < 2 or total > 24 or ajenos > 0 then
    raise exception 'El kit % debe tener de 2 a 24 botellas de su mismo aliado (tiene %, % de otro aliado)', k, total, ajenos;
  end if;
  return null;
end $$;

alter table public.productos add column if not exists puntuacion smallint;
alter table public.productos add column if not exists puntuacion_fuente text;
alter table public.productos drop constraint if exists productos_puntuacion_check;
alter table public.productos add constraint productos_puntuacion_check check (puntuacion is null or puntuacion between 1 and 100);
alter table public.productos drop constraint if exists productos_puntuacion_fuente_check;
alter table public.productos add constraint productos_puntuacion_fuente_check check (puntuacion_fuente is null or char_length(puntuacion_fuente) between 1 and 80);
-- La tienda lee el catálogo con permisos por columna.
grant select (puntuacion, puntuacion_fuente) on public.productos to anon, authenticated;

notify pgrst, 'reload schema';
