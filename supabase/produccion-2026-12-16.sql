-- PRODUCCIÓN · venta por botella, reestructura, la voz de Rafa y sus métricas (15–16 dic 2026).
-- Correr completo en el SQL Editor del proyecto de PRODUCCIÓN, antes de publicar el código. Se puede correr más de una vez.
-- La tienda actual (kits) sigue funcionando con este SQL aplicado; la venta por botella se ve al publicar el código.

-- ==================================================================
-- 20261216000000_venta_por_botella.sql
-- ==================================================================
-- Venta por botella, F1 (plan del 15 dic 2026). Solo agrega: la tienda de kits sigue igual hasta que la F2 encienda la
-- venta por botella (configuracion_envios.venta_por_botella). Se puede correr más de una vez.
--
-- Modelo de dinero (sin cambiar las reglas de la tabla pedidos):
--   total   = subtotal − descuento + envío que paga el cliente
--   aliado  = precios acordados de sus botellas + envío del aliado (lo que pagó el cliente, o el apoyo de Viviendo
--             Vino si su envío fue gratis: el 50 % del costo real de sus guías)
--   comisión (margen de Viviendo Vino) = total − aliado
-- El aliado compra y genera sus guías; Viviendo Vino le paga lo de envío junto con sus botellas.

-- 1. Configuración de envíos (una sola fila). Solo el servidor la lee y la cambia.
create table if not exists public.configuracion_envios (
  id boolean primary key default true check (id),
  -- Mientras sea false, la tienda vende kits como hoy.
  venta_por_botella boolean not null default false,
  umbral_centavos integer not null default 200000 check (umbral_centavos between 0 and 10000000),
  -- Apoyo por un envío gratis: parte del costo real de las guías que paga Viviendo Vino (5000 = 50 %).
  apoyo_bps integer not null default 5000 check (apoyo_bps between 0 and 10000),
  max_botellas smallint not null default 24 check (max_botellas between 1 and 48),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.admin_usuarios (id) on delete set null
);
insert into public.configuracion_envios (id) values (true) on conflict (id) do nothing;

-- 2. Tablas de envío: según las botellas de una selección, lo que paga el cliente (cobro) y lo que cuestan de verdad
--    las guías (costo; de ahí sale el apoyo de un envío gratis). aliado_id null = tabla estándar; un aliado con filas
--    propias usa las suyas. Cada fila cubre hasta `hasta_botellas` (desde la fila anterior + 1).
create table if not exists public.tarifas_envio (
  id uuid primary key default gen_random_uuid(),
  aliado_id uuid references public.aliados (id) on delete cascade,
  hasta_botellas smallint not null check (hasta_botellas between 1 and 48),
  cobro_centavos integer not null check (cobro_centavos between 0 and 1000000),
  costo_centavos integer not null check (costo_centavos between 0 and 1000000),
  updated_at timestamptz not null default now()
);
create unique index if not exists tarifas_envio_tope_idx
  on public.tarifas_envio (coalesce(aliado_id, '00000000-0000-0000-0000-000000000000'::uuid), hasta_botellas);
-- Estándar (Matriz de envíos con precios del cotizador de Tres Guerras, 14 dic 2026; el más alto de 5 ciudades, con
-- IVA): una guía por caja. Caja chica (1 o 2 botellas) $172.84; caja de 6 (3 a 6 botellas) $374.68. El cobro es el
-- costo redondeado hacia arriba a $5. Solo se siembra si no hay tabla estándar.
insert into public.tarifas_envio (aliado_id, hasta_botellas, cobro_centavos, costo_centavos)
select null, t.hasta, t.cobro, t.costo
from (values
  (2, 17500, 17284),     -- 1 caja chica
  (6, 37500, 37468),     -- 1 caja de 6
  (8, 55000, 54752),     -- 1 de 6 + 1 chica
  (12, 75000, 74936),    -- 2 de 6
  (14, 92500, 92220),    -- 2 de 6 + 1 chica
  (18, 112500, 112404),  -- 3 de 6
  (20, 130000, 129688),  -- 3 de 6 + 1 chica
  (24, 150000, 149872)   -- 4 de 6
) as t (hasta, cobro, costo)
where not exists (select 1 from public.tarifas_envio where aliado_id is null);

-- 3. Aliados: código postal de origen (de donde salen sus envíos). Privado: la tienda no lo lee.
alter table public.aliados add column if not exists codigo_postal_origen text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'aliados_cp_origen_valido') then
    alter table public.aliados add constraint aliados_cp_origen_valido check (codigo_postal_origen is null or codigo_postal_origen ~ '^[0-9]{5}$');
  end if;
end $$;
-- La Selezione envía desde Alvarado, Veracruz.
update public.aliados set codigo_postal_origen = '95264' where slug = 'aliado-cordoba' and codigo_postal_origen is null;

-- 4. Pedidos: tipo de venta, botellas y envío.
alter table public.pedidos add column if not exists venta text not null default 'kits';
alter table public.pedidos add column if not exists botellas smallint;
alter table public.pedidos add column if not exists envio_gratis boolean not null default false;
alter table public.pedidos add column if not exists envio_aliado_centavos integer not null default 0;
alter table public.pedidos add column if not exists apoyo_envio_centavos integer not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pedidos_venta_valida') then
    alter table public.pedidos add constraint pedidos_venta_valida check (venta in ('kits', 'botellas'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'pedidos_botellas_validas') then
    alter table public.pedidos add constraint pedidos_botellas_validas check (botellas is null or botellas between 1 and 48);
  end if;
  -- Envío gratis: el cliente no paga envío y el aliado recibe el apoyo. Si no: el aliado recibe lo que pagó el cliente.
  if not exists (select 1 from pg_constraint where conname = 'pedidos_envio_coherente') then
    alter table public.pedidos add constraint pedidos_envio_coherente check (
      apoyo_envio_centavos >= 0 and envio_aliado_centavos >= 0 and (
        (envio_gratis and envio_centavos = 0 and envio_aliado_centavos = apoyo_envio_centavos)
        or (not envio_gratis and apoyo_envio_centavos = 0 and envio_aliado_centavos = envio_centavos)
      )
    );
  end if;
end $$;
-- Los pedidos de kits de antes: sus botellas.
update public.pedidos p set botellas = s.n
from (
  select k.pedido_id, sum(i.cantidad)::smallint as n
  from public.pedido_kits k join public.pedido_items i on i.kit_id = k.id
  group by k.pedido_id
) s
where s.pedido_id = p.id and p.botellas is null and s.n between 1 and 48;

-- 5. Botellas de un pedido por botella: un renglón por vino, con hasta el tope de la compra.
alter table public.pedido_items drop constraint if exists pedido_items_cantidad_check;
alter table public.pedido_items add constraint pedido_items_cantidad_check check (cantidad between 1 and 48);

-- 6. Guías: un pedido puede ir en varias cajas, cada una con su guía.
create table if not exists public.pedido_guias (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  created_at timestamptz not null default now(),
  paqueteria text not null check (char_length(paqueteria) between 1 and 60),
  guia text not null check (char_length(guia) between 1 and 80),
  usuario_id uuid references public.admin_usuarios (id) on delete set null,
  usuario_nombre text
);
create index if not exists pedido_guias_pedido_idx on public.pedido_guias (pedido_id, created_at);
-- La guía que ya tenía cada pedido pasa a la lista.
insert into public.pedido_guias (pedido_id, created_at, paqueteria, guia)
select p.id, coalesce(p.enviado_at, p.updated_at), coalesce(nullif(p.paqueteria, ''), 'Paquetería'), p.guia
from public.pedidos p
where nullif(p.guia, '') is not null
  and not exists (select 1 from public.pedido_guias g where g.pedido_id = p.id and g.guia = p.guia);

-- 7. Códigos de descuento: mínimo en botellas o en pesos, y tipo "envío gratis" (sin valor).
alter table public.codigos_descuento add column if not exists min_botellas smallint;
alter table public.codigos_descuento add column if not exists min_subtotal_centavos integer;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'codigos_descuento_min_botellas_valido') then
    alter table public.codigos_descuento add constraint codigos_descuento_min_botellas_valido check (min_botellas is null or min_botellas between 2 and 48);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'codigos_descuento_min_subtotal_valido') then
    alter table public.codigos_descuento add constraint codigos_descuento_min_subtotal_valido check (min_subtotal_centavos is null or min_subtotal_centavos > 0);
  end if;
end $$;
alter table public.codigos_descuento drop constraint if exists codigos_descuento_tipo_check;
alter table public.codigos_descuento add constraint codigos_descuento_tipo_check check (tipo in ('porcentaje', 'monto', 'envio_gratis'));
alter table public.codigos_descuento drop constraint if exists codigos_descuento_check;
alter table public.codigos_descuento add constraint codigos_descuento_check check (
  (tipo = 'envio_gratis' and valor >= 0) or (tipo <> 'envio_gratis' and valor > 0 and (tipo <> 'porcentaje' or valor <= 9000))
);
-- "Desde N kits" pasa a "desde N × 6 botellas": significa lo mismo y sirve para los dos tipos de carrito.
update public.codigos_descuento set min_botellas = least(48, min_kits * 6), min_kits = null where min_kits is not null and min_kits > 1;
update public.codigos_descuento set min_kits = null where min_kits = 1;

-- 8. Crear un pedido: igual que en 20261202000000_compras.sql, más su tipo de venta, sus botellas y su envío (el
--    paquete de una venta por botella no cuenta como kit).
create or replace function public.crear_pedido(p_pedido jsonb, p_kits jsonb, p_evento jsonb)
returns table (pedido_id uuid, pedido_folio text, cambios jsonb, reserva_expira_at timestamptz)
language plpgsql as $$
#variable_conflict use_column
declare
  v_id uuid;
  v_folio text;
  v_kit jsonb;
  v_kit_id uuid;
  v_pos smallint := 0;
  v_faltan jsonb;
  v_cambios jsonb := '[]'::jsonb;
  v_minutos integer := nullif(p_pedido->>'reserva_minutos', '')::integer;
  v_expira timestamptz;
  v_codigo uuid := nullif(p_pedido->>'codigo_id', '')::uuid;
  v_motivo text;
  v_compra uuid := coalesce(nullif(p_pedido->>'compra_id', '')::uuid, gen_random_uuid());
begin
  -- Limpieza: los pagos que nunca llegaron (apartado vencido hace más de un día) pasan a "vencido".
  update public.pedidos set estado = 'vencido', updated_at = now()
  where estado = 'pendiente_pago' and reserva_expira_at < now() - interval '1 day';

  insert into public.pedidos (
    aliado_id, estado, prueba, cliente_nombre, cliente_email, cliente_telefono, calle, colonia, codigo_postal, ciudad,
    estado_mx, referencias, recibe, factura, promos, origen, subtotal_centavos, envio_centavos, total_centavos,
    comision_bps, comision_centavos, aliado_centavos, modelo, comision_mp_centavos, pagado_at, reserva_token_hash,
    codigo_id, codigo, descuento_centavos, compra_id,
    venta, envio_gratis, envio_aliado_centavos, apoyo_envio_centavos
  )
  select (p->>'aliado_id')::uuid, 'pendiente_pago', coalesce((p->>'prueba')::boolean, false), p->>'cliente_nombre',
    p->>'cliente_email', p->>'cliente_telefono', p->>'calle', p->>'colonia', p->>'codigo_postal', p->>'ciudad',
    p->>'estado_mx', nullif(p->>'referencias', ''), nullif(p->>'recibe', ''), coalesce((p->>'factura')::boolean, false),
    coalesce((p->>'promos')::boolean, false), nullif(p->>'origen', ''), (p->>'subtotal_centavos')::integer,
    (p->>'envio_centavos')::integer, (p->>'total_centavos')::integer, (p->>'comision_bps')::integer,
    (p->>'comision_centavos')::integer, (p->>'aliado_centavos')::integer, coalesce(p->>'modelo', 'comision'),
    (p->>'comision_mp_centavos')::integer, null, nullif(p->>'reserva_token_hash', ''),
    v_codigo, case when v_codigo is null then null else upper(p->>'codigo') end, coalesce(nullif(p->>'descuento_centavos', '')::integer, 0), v_compra,
    coalesce(nullif(p->>'venta', ''), 'kits'), coalesce((p->>'envio_gratis')::boolean, false),
    coalesce(nullif(p->>'envio_aliado_centavos', '')::integer, (p->>'envio_centavos')::integer, 0),
    coalesce(nullif(p->>'apoyo_envio_centavos', '')::integer, 0)
  from (select p_pedido as p) as x
  returning pedidos.id, pedidos.folio into v_id, v_folio;

  for v_kit in select * from jsonb_array_elements(p_kits) loop
    v_pos := v_pos + 1;
    insert into public.pedido_kits (pedido_id, posicion, grupo, total_centavos)
    values (v_id, v_pos, v_kit->>'grupo', (v_kit->>'total_centavos')::integer)
    returning pedido_kits.id into v_kit_id;
    insert into public.pedido_items (kit_id, producto_id, slug, nombre, precio_centavos, precio_aliado_centavos, cantidad)
    select v_kit_id, (i->>'producto_id')::uuid, i->>'slug', i->>'nombre', (i->>'precio_centavos')::integer,
      (i->>'precio_aliado_centavos')::integer, (i->>'cantidad')::smallint
    from jsonb_array_elements(v_kit->'items') as i;
  end loop;
  update public.pedidos set
    kits = case when coalesce(p_pedido->>'venta', 'kits') = 'botellas' then 0 else v_pos end,
    botellas = (select nullif(sum(i.cantidad), 0)::smallint from public.pedido_kits k join public.pedido_items i on i.kit_id = k.id where k.pedido_id = v_id)
  where pedidos.id = v_id;

  insert into public.pedido_eventos (pedido_id, tipo, estado, detalle, usuario_id, usuario_nombre)
  values (v_id, 'creado', 'pendiente_pago', p_evento->>'detalle', nullif(p_evento->>'usuario_id', '')::uuid, p_evento->>'usuario_nombre');

  -- Código de descuento: se bloquea y se revisa con el pedido ya contado (vigencia, usos, por cliente, mínimo).
  if v_codigo is not null then
    perform 1 from public.codigos_descuento where id = v_codigo for update;
    v_motivo := public._codigo_motivo(v_codigo, v_compra, p_pedido->>'cliente_email', coalesce(nullif(p_pedido->>'compra_kits', '')::integer, v_pos), true);
    if v_motivo is not null then
      raise exception 'codigo_invalido' using detail = v_motivo;
    end if;
  end if;

  v_faltan := public._inventario_faltantes(public._pedido_botellas(v_id), v_id);
  if jsonb_array_length(v_faltan) > 0 then
    raise exception 'sin_existencias' using detail = v_faltan::text;
  end if;

  if p_pedido->>'estado' = 'pagado' then
    v_cambios := public._inventario_mover(v_id, -1, 'venta', nullif(p_evento->>'usuario_id', '')::uuid, p_evento->>'usuario_nombre');
    update public.pedidos set estado = 'pagado', pagado_at = now(), inventario_descontado = true where pedidos.id = v_id;
    insert into public.pagos (pedido_id, proveedor, estado, monto_centavos, comision_proveedor_centavos)
    values (v_id, case when coalesce((p_pedido->>'prueba')::boolean, false) then 'prueba' else 'mercadopago' end, 'aprobado',
      (p_pedido->>'total_centavos')::integer, (p_pedido->>'comision_mp_centavos')::integer);
    insert into public.pedido_eventos (pedido_id, tipo, estado, detalle, usuario_id, usuario_nombre)
    values (v_id, 'estado', 'pagado', null, nullif(p_evento->>'usuario_id', '')::uuid, p_evento->>'usuario_nombre'),
      (v_id, 'inventario', null, 'Se descontaron ' || public._botellas_total(public._pedido_botellas(v_id)) || ' botellas del inventario', null, null);
  elsif v_minutos is not null then
    v_expira := now() + make_interval(mins => v_minutos);
    update public.pedidos set reserva_expira_at = v_expira where pedidos.id = v_id;
    insert into public.pedido_eventos (pedido_id, tipo, detalle)
    values (v_id, 'inventario', 'Botellas apartadas ' || v_minutos || ' minutos mientras se paga');
  end if;

  return query select v_id, v_folio, v_cambios, v_expira;
end $$;
revoke all on function public.crear_pedido(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crear_pedido(jsonb, jsonb, jsonb) to service_role;

-- 9. Crear una compra: igual que antes y, con todos sus pedidos ya creados, revisa el mínimo de botellas o de pesos del
--    código con toda la compra.
create or replace function public.crear_compra(p_pedidos jsonb, p_evento jsonb)
returns table (pedido_id uuid, pedido_folio text, cambios jsonb, reserva_expira_at timestamptz)
language plpgsql as $$
#variable_conflict use_column
declare
  v_parte jsonb;
  v_row record;
  v_compra uuid;
  v_codigo uuid;
  c record;
  v_botellas integer;
  v_subtotal integer;
begin
  if jsonb_array_length(p_pedidos) = 0 then
    raise exception 'compra_vacia';
  end if;
  for v_parte in select * from jsonb_array_elements(p_pedidos) loop
    for v_row in select * from public.crear_pedido(v_parte->'pedido', v_parte->'kits', p_evento) loop
      v_compra := coalesce(v_compra, (select compra_id from public.pedidos where pedidos.id = v_row.pedido_id));
      v_codigo := coalesce(v_codigo, nullif(v_parte->'pedido'->>'codigo_id', '')::uuid);
      pedido_id := v_row.pedido_id;
      pedido_folio := v_row.pedido_folio;
      cambios := v_row.cambios;
      reserva_expira_at := v_row.reserva_expira_at;
      return next;
    end loop;
  end loop;

  if v_codigo is not null then
    select * into c from public.codigos_descuento where id = v_codigo;
    select coalesce(sum(p.botellas), 0), coalesce(sum(p.subtotal_centavos), 0) into v_botellas, v_subtotal
    from public.pedidos p where p.compra_id = v_compra;
    if c.min_botellas is not null and v_botellas < c.min_botellas then
      raise exception 'codigo_invalido' using detail = 'min_botellas';
    end if;
    if c.min_subtotal_centavos is not null and v_subtotal < c.min_subtotal_centavos then
      raise exception 'codigo_invalido' using detail = 'min_subtotal';
    end if;
  end if;
end $$;
revoke all on function public.crear_compra(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crear_compra(jsonb, jsonb) to service_role;

-- 10. Seguridad: tablas nuevas solo para el servidor.
alter table public.configuracion_envios enable row level security;
alter table public.tarifas_envio enable row level security;
alter table public.pedido_guias enable row level security;
revoke all on public.configuracion_envios, public.tarifas_envio, public.pedido_guias from anon, authenticated;

notify pgrst, 'reload schema';

-- ==================================================================
-- 20261217000000_carritos_botellas.sql
-- ==================================================================
-- Métricas de carrito por botella (F3, 15 dic 2026). Antes se guardaba el número de kits (0 a 10); ahora el carrito
-- cuenta botellas sueltas (1 a 48). Los eventos anteriores conservan sus kits. Se puede correr más de una vez.
alter table public.carrito_eventos add column if not exists botellas smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'carrito_eventos_botellas_valido') then
    alter table public.carrito_eventos add constraint carrito_eventos_botellas_valido check (botellas is null or botellas between 0 and 48);
  end if;
end $$;
notify pgrst, 'reload schema';

-- ==================================================================
-- dev-2026-12-15-activar-venta-por-botella.sql
-- ==================================================================
-- Venta por botella, F2 (15 dic 2026): enciende la venta por botella y cambia la marquesina.
-- Solo para dev/staging. Se puede correr más de una vez.
update public.configuracion_envios set venta_por_botella = true;

update public.anuncios set texto = 'Desde 1 botella, de la selección que quieras'
where texto = 'Kits de 6 botellas con envío incluido';
update public.anuncios set texto = 'Envío gratis desde $2,000 por selección'
where texto = 'Tú eliges las 6 botellas de tu kit';
update public.anuncios set texto = 'Mezcla vinos de distintas selecciones en un solo pago'
where texto = 'Repite las botellas que quieras';

notify pgrst, 'reload schema';

-- ==================================================================
-- dev-2026-12-15-marquesina-editorial.sql
-- ==================================================================
-- Marquesina con línea editorial (15 dic 2026). Solo dev/staging. Se puede correr más de una vez.
-- Va después de dev-2026-12-15-activar-venta-por-botella.sql.
update public.anuncios set texto = 'La selección de vinos de Rafa Aguirre'
where texto in ('Desde 1 botella, de la selección que quieras', 'Kits de 6 botellas con envío incluido');
update public.anuncios set texto = 'Vinos con algo que contar, de distintas regiones'
where texto = 'Selecciones de vino de distintas regiones';
update public.anuncios set texto = 'Envío gratis desde $2,000 por selección'
where texto = 'Tú eliges las 6 botellas de tu kit';
update public.anuncios set texto = 'Desde 1 botella, mezcla las selecciones que quieras'
where texto in ('Mezcla vinos de distintas selecciones en un solo pago', 'Repite las botellas que quieras');
notify pgrst, 'reload schema';

-- ==================================================================
-- dev-2026-12-16-reestructura.sql
-- ==================================================================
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

-- ==================================================================
-- 20261219000000_voz_de_rafa.sql
-- ==================================================================
-- La voz de Rafa (15 dic 2026): un audio de ~45 s por vino, con su forma de onda y su transcripción.
-- Los 10 primeros viven en public/audio/vinos/ (se despliegan con el código); los que se suban desde el panel van al
-- bucket público "audios". Se puede correr más de una vez.

alter table public.productos add column if not exists audio_url text;
alter table public.productos add column if not exists audio_segundos numeric(5, 1);
alter table public.productos add column if not exists audio_picos smallint[];
alter table public.productos add column if not exists audio_texto text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'productos_audio_segundos_check') then
    alter table public.productos add constraint productos_audio_segundos_check check (audio_segundos is null or (audio_segundos > 0 and audio_segundos <= 300));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'productos_audio_picos_check') then
    alter table public.productos add constraint productos_audio_picos_check check (audio_picos is null or cardinality(audio_picos) between 8 and 128);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'productos_audio_texto_check') then
    alter table public.productos add constraint productos_audio_texto_check check (audio_texto is null or char_length(audio_texto) <= 3000);
  end if;
end $$;

-- La tienda lee el catálogo con permisos por columna.
grant select (audio_url, audio_segundos, audio_picos, audio_texto) on public.productos to anon, authenticated;

-- Audios que se suben desde el panel: bucket público de solo lectura; solo el servidor sube.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audios', 'audios', true, 4194304, array['audio/mpeg', 'audio/mp4', 'audio/x-m4a'])
on conflict (id) do nothing;

-- Audios de la voz de Rafa que viven en public/audio/vinos/ (los 19 vinos de La Selezione, 15 dic 2026).
-- Solo llena los que no tienen audio: si después se cambia uno desde el panel, correr esto otra vez no lo pisa.
update public.productos p set audio_url = v.url, audio_segundos = v.segundos, audio_picos = v.picos
from (values
  ('amarone-della-valpolicella-classico-docg-2017', '/audio/vinos/amarone-della-valpolicella-classico-docg-2017.mp3', 55.1, '{62,83,95,79,49,92,87,55,53,76,49,78,84,77,68,70,83,61,48,76,50,78,86,70,100,77,58,90,91,80,75,59,77,71,38,87,80,64,63,73,63,98,72,58,100,95,73,80,69,45,80,47,100,71,75,61}'::smallint[]),
  ('cabernet-sauvignon-veneto-igt-2024', '/audio/vinos/cabernet-sauvignon-veneto-igt-2024.mp3', 43.0, '{75,70,87,72,77,89,73,79,40,91,91,81,73,90,80,67,54,74,93,74,64,46,100,91,48,93,58,52,70,70,67,73,88,86,24,100,80,84,77,47,100,84,90,90,85,56,85,66,81,47,93,65,97,81,63,62}'::smallint[]),
  ('chardonnay-vento-igt-2024', '/audio/vinos/chardonnay-vento-igt-2024.mp3', 39.9, '{77,55,82,97,87,61,76,45,100,77,76,86,76,57,88,74,71,82,89,95,55,97,86,38,52,85,77,63,79,100,79,62,79,91,74,84,47,85,92,84,77,73,89,79,92,49,100,93,60,73,77,29,97,78,52,80}'::smallint[]),
  ('don-carlo-rosso-veneto-igt-2018', '/audio/vinos/don-carlo-rosso-veneto-igt-2018.mp3', 48.2, '{66,95,79,41,100,87,70,77,59,56,100,84,59,99,85,82,90,68,98,79,83,74,74,66,87,91,63,56,89,87,72,77,74,78,86,56,67,57,100,75,53,96,81,80,94,58,88,87,83,56,80,70,92,82,79,78}'::smallint[]),
  ('falanghina-puglia-igt', '/audio/vinos/falanghina-puglia-igt.mp3', 44.5, '{66,63,75,100,65,95,72,67,48,88,79,61,37,90,90,81,37,100,81,66,66,68,40,92,72,80,76,61,73,86,51,88,78,79,60,82,81,88,76,71,98,75,82,91,42,100,58,100,81,36,89,44,86,76,66,58}'::smallint[]),
  ('langhe-nebbiolo', '/audio/vinos/langhe-nebbiolo.mp3', 51.2, '{60,86,68,71,69,54,77,84,60,69,73,87,73,47,94,77,89,68,100,60,67,94,69,68,91,91,100,57,88,77,82,64,76,69,60,63,84,36,90,77,44,100,83,86,80,55,89,68,77,73,64,69,71,75,77,71}'::smallint[]),
  ('merlot-veneto-igt-2024', '/audio/vinos/merlot-veneto-igt-2024.mp3', 45.8, '{68,78,88,53,96,70,92,82,66,83,48,78,88,56,100,70,71,40,100,84,86,93,83,51,96,71,85,74,73,85,72,51,90,88,68,77,63,56,90,74,38,96,79,83,100,35,91,72,79,57,69,68,81,70,76,61}'::smallint[]),
  ('montepulciano-d-abruzzo-doc-2024', '/audio/vinos/montepulciano-d-abruzzo-doc-2024.mp3', 49.9, '{64,73,84,100,75,58,94,75,74,70,73,92,89,97,86,87,88,38,87,95,67,91,91,67,74,53,88,82,85,72,82,81,89,29,78,84,62,47,93,79,37,100,78,86,100,89,72,78,69,53,74,65,80,92,77,69}'::smallint[]),
  ('pinot-grigio-delle-venezie-doc-2024', '/audio/vinos/pinot-grigio-delle-venezie-doc-2024.mp3', 45.1, '{67,75,85,85,39,77,92,38,85,84,93,71,50,93,70,72,73,81,76,71,76,35,100,85,87,84,83,60,84,94,85,71,74,60,85,56,88,84,71,90,83,83,84,89,39,98,87,78,87,46,100,47,100,67,72,85}'::smallint[]),
  ('pinot-grigio-delle-venezie-doc-blush-rosado-2025', '/audio/vinos/pinot-grigio-delle-venezie-doc-blush-rosado-2025.mp3', 43.9, '{76,69,95,86,89,56,100,70,66,97,97,55,82,57,92,76,80,80,80,49,94,92,94,67,85,81,54,79,69,84,84,81,48,87,80,81,86,84,100,93,73,98,97,89,94,75,71,93,49,84,74,93,100,67,67,79}'::smallint[]),
  ('primitivo-2025-double-gold', '/audio/vinos/primitivo-2025-double-gold.mp3', 40.5, '{63,57,97,96,74,85,66,46,61,80,91,71,71,16,88,100,40,93,94,53,87,84,83,65,80,23,86,66,42,100,85,71,66,31,91,85,77,40,77,89,81,81,80,80,29,86,71,60,58,73,83,32,100,57,43,75}'::smallint[]),
  ('primitivo-di-manduria-doc-2023', '/audio/vinos/primitivo-di-manduria-doc-2023.mp3', 50.0, '{65,88,84,86,72,62,90,85,100,65,66,87,63,73,95,55,80,86,73,59,96,84,64,78,91,79,86,61,86,72,76,55,99,80,88,93,69,75,86,71,63,83,100,89,89,61,82,58,83,64,81,58,100,72,62,73}'::smallint[]),
  ('prosecco-doc-spumante-brut-imperial', '/audio/vinos/prosecco-doc-spumante-brut-imperial.mp3', 51.3, '{73,94,80,97,99,77,74,34,100,82,87,59,51,85,72,82,83,88,82,73,84,90,84,48,100,90,68,97,84,58,72,91,73,64,82,60,85,92,89,72,95,86,89,77,100,69,84,90,76,76,75,74,100,81,70,67}'::smallint[]),
  ('rose-extra-dry-921', '/audio/vinos/rose-extra-dry-921.mp3', 45.7, '{66,93,79,65,73,83,74,75,29,100,85,92,78,68,69,87,48,89,88,70,64,64,98,92,95,75,70,97,76,61,71,84,71,97,75,76,94,79,80,86,100,74,81,100,50,96,66,78,70,76,53,82,87,89,44,70}'::smallint[]),
  ('sangiovese-puglia-igt-2024-double-gold', '/audio/vinos/sangiovese-puglia-igt-2024-double-gold.mp3', 47.7, '{60,61,83,100,61,79,69,79,97,74,60,66,72,88,71,71,80,77,59,78,96,71,100,79,73,73,97,43,93,83,47,81,71,31,82,69,100,72,67,94,80,41,92,85,95,86,49,88,80,77,71,73,85,72,64,65}'::smallint[]),
  ('sauvignon-blanc-trevenezie-igt-2024', '/audio/vinos/sauvignon-blanc-trevenezie-igt-2024.mp3', 46.4, '{76,79,85,93,92,54,86,92,85,89,57,87,85,62,65,100,91,92,81,100,81,42,88,81,97,51,84,95,42,98,88,71,85,39,85,87,62,96,74,87,73,92,86,85,87,63,100,96,81,73,85,58,100,75,77,73}'::smallint[]),
  ('soave-doc-2024', '/audio/vinos/soave-doc-2024.mp3', 45.5, '{67,79,91,95,92,97,100,75,87,55,75,70,98,79,88,85,83,66,35,90,84,97,73,94,90,20,97,96,51,88,89,39,78,95,88,72,95,41,90,87,69,83,100,73,92,100,34,85,90,91,55,91,25,86,72,77}'::smallint[]),
  ('traminer-aromatico-trevenezie-igt-2025', '/audio/vinos/traminer-aromatico-trevenezie-igt-2025.mp3', 45.4, '{72,84,90,93,85,92,89,35,100,88,79,77,31,79,78,85,63,89,93,86,34,92,100,57,83,27,73,79,74,60,62,83,81,50,87,94,54,97,86,72,89,88,71,74,85,86,59,100,55,78,73,89,89,61,77,60}'::smallint[]),
  ('valpolicella-ripasso-classico-superiore-doc-2020', '/audio/vinos/valpolicella-ripasso-classico-superiore-doc-2020.mp3', 47.7, '{68,83,72,97,67,78,72,81,69,100,67,49,100,82,57,95,89,77,87,74,72,68,86,82,70,87,85,67,51,82,72,53,83,61,71,56,96,79,46,100,92,81,61,80,85,83,71,86,55,76,25,93,72,68,71,56}'::smallint[])
) as v(slug, url, segundos, picos)
where p.slug = v.slug and (p.audio_url is null or p.audio_url like '/audio/vinos/%');


-- ==================================================================
-- 20261220000000_voz_metricas.sql
-- ==================================================================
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
