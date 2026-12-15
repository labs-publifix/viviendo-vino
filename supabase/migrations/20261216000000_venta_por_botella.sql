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
