-- Métricas de carrito (9 dic 2026). Cada carrito lleva un identificador al azar que vive en el navegador (sin datos
-- personales). La tienda registra tres momentos: se creó (primer kit), se vio el carrito y se llegó al checkout.
-- "Continuar al pago" y el pago se leen de los pedidos, que guardan el identificador del carrito que los originó.
-- Solo el servidor escribe y lee (secret key). Se puede correr más de una vez.

create table if not exists public.carrito_eventos (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  carrito_id uuid not null,
  tipo text not null check (tipo in ('creado', 'carrito', 'checkout')),
  kits smallint check (kits is null or kits between 0 and 10)
);
-- Cada momento cuenta una vez por carrito.
create unique index if not exists carrito_eventos_unico on public.carrito_eventos (carrito_id, tipo);
create index if not exists carrito_eventos_fecha on public.carrito_eventos (created_at);
alter table public.carrito_eventos enable row level security;
revoke all on public.carrito_eventos from anon, authenticated;

-- El carrito del que salió cada pedido (para saber qué carritos llegaron al pago y cuáles se pagaron).
alter table public.pedidos add column if not exists carrito_id uuid;
create index if not exists pedidos_carrito_idx on public.pedidos (carrito_id) where carrito_id is not null;
