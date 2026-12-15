-- DEV · reestructura del 16 dic 2026: (1) vinos destacados, (2) kits con envío gratis, (3) franja de anuncio.
-- Se puede correr más de una vez. Correr completo en el SQL Editor del proyecto de dev.

-- Vinos destacados en la portada (reestructura del 16 dic 2026). El administrador los marca en Catálogo › Vinos con
-- la estrella; la portada muestra hasta 8. Si no hay ninguno marcado, la portada elige sola (uno de cada tipo).
-- Se puede correr más de una vez.
alter table public.productos add column if not exists destacado boolean not null default false;
create index if not exists productos_destacado_idx on public.productos (destacado) where destacado;
-- La tienda lee el catálogo con permisos por columna: hay que dejarle leer esta también.
grant select (destacado) on public.productos to anon, authenticated;
notify pgrst, 'reload schema';

-- Kits con envío gratis (reestructura del 16 dic 2026, decisión D9): los dos kits que no llegaban a $2,000 cambian
-- su contenido para pasar el umbral. Mismas 6 botellas de La Selezione; no toca precios ni inventario.
--   Blancos frescos: el Soave se cambia por un Prosecco         → $2,065
--   Tintos de diario: seis tintos distintos, uno de cada uno    → $2,017
-- Se puede correr más de una vez (borra y vuelve a escribir las botellas de cada kit en una sola transacción).
begin;

delete from public.kits_prearmados_items
where kit_id in (select id from public.kits_prearmados where slug in ('blancos-frescos', 'tintos-de-diario'));

insert into public.kits_prearmados_items (kit_id, producto_id, cantidad)
select k.id, p.id, v.cantidad
from (values
  ('blancos-frescos', 'sauvignon-blanc-trevenezie-igt-2024', 2),
  ('blancos-frescos', 'pinot-grigio-delle-venezie-doc-2024', 2),
  ('blancos-frescos', 'falanghina-puglia-igt', 1),
  ('blancos-frescos', 'prosecco-doc-spumante-brut-imperial', 1),
  ('tintos-de-diario', 'merlot-veneto-igt-2024', 1),
  ('tintos-de-diario', 'montepulciano-d-abruzzo-doc-2024', 1),
  ('tintos-de-diario', 'cabernet-sauvignon-veneto-igt-2024', 1),
  ('tintos-de-diario', 'sangiovese-puglia-igt-2024-double-gold', 1),
  ('tintos-de-diario', 'primitivo-2025-double-gold', 1),
  ('tintos-de-diario', 'langhe-nebbiolo', 1)
) as v(kit, producto, cantidad)
join public.kits_prearmados k on k.slug = v.kit
join public.productos p on p.slug = v.producto;

update public.kits_prearmados
set descripcion = 'Tres blancos del Véneto y Puglia, de la acidez viva a la fruta madura, y un Prosecco para brindar.'
where slug = 'blancos-frescos';
update public.kits_prearmados
set descripcion = 'Seis tintos de La Selezione, uno de cada uno: del Merlot y el Montepulciano al Nebbiolo, para abrir cualquier día.'
where slug = 'tintos-de-diario';

commit;
notify pgrst, 'reload schema';

-- Franja de anuncio (reestructura del 16 dic 2026, decisión D4): la tienda muestra solo el primer mensaje
-- encendido, fijo. Este SQL pone primero el mensaje de confianza de la compra; los demás quedan guardados en
-- Marquesina y anuncios, en su mismo orden. Se puede correr más de una vez.
begin;
update public.anuncios set orden = orden + 1
where texto <> 'Envío gratis desde $2,000 por selección · Desde 1 botella'
  and not exists (select 1 from public.anuncios where texto = 'Envío gratis desde $2,000 por selección · Desde 1 botella' and orden = 0 and activo);
insert into public.anuncios (texto, enlace, orden, activo)
select 'Envío gratis desde $2,000 por selección · Desde 1 botella', null, 0, true
where not exists (select 1 from public.anuncios where texto = 'Envío gratis desde $2,000 por selección · Desde 1 botella');
update public.anuncios set orden = 0, activo = true, inicia_at = null, termina_at = null
where texto = 'Envío gratis desde $2,000 por selección · Desde 1 botella';
commit;

notify pgrst, 'reload schema';
