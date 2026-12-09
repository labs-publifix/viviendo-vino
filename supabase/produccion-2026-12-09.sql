-- PRODUCCIÓN · ajustes del 9 dic 2026 (aviso de cobro rechazado, marquesina sin precio, métricas de carritos).
-- Se puede correr más de una vez. Pegar completo en el SQL Editor de producción y dar Run.

-- Aviso interno de cobro rechazado (9 dic 2026): nuevo tipo de correo en el registro. Se puede correr más de una vez.
alter table public.correos_enviados drop constraint if exists correos_enviados_tipo_check;
alter table public.correos_enviados add constraint correos_enviados_tipo_check
  check (tipo in ('pedido_confirmado', 'pedido_enviado', 'pedido_entregado', 'pedido_equipo', 'pedido_pago_rechazado', 'cobro_rechazado_equipo', 'quiz_perfil', 'guia', 'inventario_pocas', 'inventario_agotado'));

-- Sin precios de kit en la tienda (9 dic 2026): la marquesina deja el "Arma tu kit desde {desde}".
update public.anuncios set texto = 'Tú eliges las 6 botellas de tu kit' where texto ilike '%{desde}%';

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

notify pgrst, 'reload schema';
