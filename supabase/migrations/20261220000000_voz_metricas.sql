-- Métricas de la voz de Rafa (16 dic 2026). Cada vez que alguien le da play a un audio es una "escucha", con un
-- identificador al azar; quien escucha lleva otro identificador al azar del navegador (sin datos personales).
-- Momentos de una escucha: empezó (y desde dónde), llegó al 25 %, 50 % y 75 %, terminó, y si después agregó ese vino
-- al carrito. Solo el servidor escribe y lee (secret key). Se puede correr más de una vez.

create table if not exists public.voz_eventos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  escucha_id uuid not null,
  oyente_id uuid not null,
  producto_slug text not null check (char_length(producto_slug) between 1 and 120),
  tipo text not null check (tipo in ('inicio', 'p25', 'p50', 'p75', 'completo', 'carrito')),
  origen text check (origen is null or origen in ('tarjeta', 'foto', 'ficha', 'reproductor', 'sistema'))
);
-- Cada momento cuenta una vez por escucha.
create unique index if not exists voz_eventos_unico on public.voz_eventos (escucha_id, tipo);
create index if not exists voz_eventos_fecha on public.voz_eventos (created_at);
alter table public.voz_eventos enable row level security;
revoke all on public.voz_eventos from anon, authenticated;

notify pgrst, 'reload schema';
