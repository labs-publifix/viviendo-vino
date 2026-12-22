-- PRODUCCIÓN · Quiz por plan en la portada, kits desde 2 botellas y calificación de vinos (23 dic 2026).
-- Se puede correr más de una vez.

-- ===== 20261223000000_quiz_por_plan.sql =====
-- Quiz IA "¿Qué vino va con tu plan?" (22 dic 2026): recomienda desde 1 botella y es el primer contacto de la portada.
-- 1) quiz_sessions guarda la recomendación nueva y el carrito al que se agregó (para saber si terminó en compra).
-- 2) quiz_events acepta los pasos nuevos. 3) Interruptor de la portada. 4) La voz de Rafa se mide también en el quiz.
-- Se puede correr más de una vez. No borra ni cambia los resultados que ya existen.

alter table public.quiz_sessions add column if not exists version smallint not null default 1;
alter table public.quiz_sessions add column if not exists recomendacion jsonb;
alter table public.quiz_sessions add column if not exists carrito_id uuid;
create index if not exists quiz_sessions_carrito_idx on public.quiz_sessions (carrito_id) where carrito_id is not null;

alter table public.quiz_events drop constraint if exists quiz_events_tipo_check;
alter table public.quiz_events add constraint quiz_events_tipo_check check (tipo in (
  'inicio', 'pregunta', 'comentario', 'resultado', 'compartido', 'copiado', 'tarjeta', 'carrito', 'prearmado', 'segundo_kit',
  'guardar', 'repetir', 'repetir_perfil', 'visita_compartida',
  'afinar', 'cerrar', 'ver_vinos'));

create table if not exists public.configuracion_tienda (
  id boolean primary key default true check (id),
  quiz_en_portada boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.configuracion_tienda (id) values (true) on conflict (id) do nothing;
alter table public.configuracion_tienda enable row level security;
revoke all on public.configuracion_tienda from anon, authenticated;

alter table public.voz_eventos drop constraint if exists voz_eventos_origen_check;
alter table public.voz_eventos add constraint voz_eventos_origen_check
  check (origen is null or origen in ('tarjeta', 'foto', 'ficha', 'reproductor', 'sistema', 'blog', 'quiz'));

-- ===== 20261224000000_kits_y_calificacion.sql =====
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
