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

notify pgrst, 'reload schema';
