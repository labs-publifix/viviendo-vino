-- Vinos destacados en la portada (reestructura del 16 dic 2026). El administrador los marca en Catálogo › Vinos con
-- la estrella; la portada muestra hasta 8. Si no hay ninguno marcado, la portada elige sola (uno de cada tipo).
-- Se puede correr más de una vez.
alter table public.productos add column if not exists destacado boolean not null default false;
create index if not exists productos_destacado_idx on public.productos (destacado) where destacado;
-- La tienda lee el catálogo con permisos por columna: hay que dejarle leer esta también.
grant select (destacado) on public.productos to anon, authenticated;
notify pgrst, 'reload schema';
