-- PRODUCCIÓN · actualizaciones del 1 y 2 dic 2026 (kit por aliado, compras con varios aliados, alta y bajas de aliados, narrativa).
-- Correr completo, una sola vez, en el SQL Editor de Supabase de PRODUCCIÓN, ANTES de publicar el código. Se puede repetir sin daño.

-- ======================================================================
-- 20261201000000_kit_por_aliado.sql
-- ======================================================================
-- Kit por aliado (decisiones de Rafa, 1 dic 2026). La regla del kit deja de ser el grupo de botellas y pasa a ser
-- el aliado: 6 botellas, todas del mismo aliado, mezcla libre (también los espumosos). Los grupos quedan opcionales.
-- En la tienda cada aliado se presenta como una "selección" con un alias; su nombre real ya no es público.
-- Se puede correr más de una vez.

-- 1. Alias público del aliado (lo que ve el cliente) y su texto de presentación.
alter table public.aliados add column if not exists nombre_publico text;
alter table public.aliados add column if not exists descripcion_publica text;
alter table public.aliados add column if not exists orden integer not null default 0;
alter table public.aliados drop constraint if exists aliados_nombre_publico_check;
alter table public.aliados add constraint aliados_nombre_publico_check
  check (nombre_publico is null or char_length(btrim(nombre_publico)) between 2 and 80);
alter table public.aliados drop constraint if exists aliados_descripcion_publica_check;
alter table public.aliados add constraint aliados_descripcion_publica_check
  check (descripcion_publica is null or char_length(descripcion_publica) <= 600);

-- Alias del aliado actual (decisión de Rafa, 1 dic 2026): "La Selezione", sin el nombre real de la empresa.
-- Se cambia desde el panel: Configuración › Aliados.
update public.aliados set nombre_publico = 'La Selezione'
where slug = 'aliado-cordoba' and (nombre_publico is null or nombre_publico = 'In Vino Veritas · La Selezione');

-- 2. La tienda (llave publicable) deja de poder leer el nombre real del aliado: solo su alias y presentación.
revoke select on public.aliados from anon, authenticated;
grant select (id, slug, nombre_publico, descripcion_publica, orden, activo) on public.aliados to anon, authenticated;

-- 3. El grupo de botellas es opcional. Si un vino lo tiene, sigue siendo de su mismo aliado.
alter table public.productos alter column grupo_id drop not null;

create or replace function public.productos_grupo_mismo_aliado() returns trigger
language plpgsql as $$
begin
  if new.grupo_id is not null
     and not exists (select 1 from public.grupos_botella g where g.id = new.grupo_id and g.aliado_id = new.aliado_id) then
    raise exception 'El grupo % no pertenece al aliado del producto', new.grupo_id;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 4. Un vino que está en un kit prearmado no cambia de aliado (el kit quedaría mezclado).
create or replace function public.productos_aliado_en_kit() returns trigger
language plpgsql as $$
begin
  if new.aliado_id is distinct from old.aliado_id
     and exists (select 1 from public.kits_prearmados_items i where i.producto_id = new.id) then
    raise exception 'El vino % está en un kit prearmado: quítalo del kit antes de cambiarlo de aliado', new.id;
  end if;
  return new;
end $$;
drop trigger if exists productos_aliado_en_kit on public.productos;
create trigger productos_aliado_en_kit before update of aliado_id on public.productos
  for each row execute function public.productos_aliado_en_kit();

-- 5. La base rechaza un kit prearmado que no sea de 6 botellas del aliado del kit (antes: del mismo grupo).
--    Se valida al confirmar la transacción, para poder insertar los renglones uno por uno.
create or replace function public.validar_kit_prearmado() returns trigger
language plpgsql as $$
declare
  k uuid := coalesce(new.kit_id, old.kit_id);
  v_aliado uuid;
  total integer;
  aliados integer;
  ajenos integer;
begin
  select aliado_id into v_aliado from public.kits_prearmados where id = k;
  if not found then
    return null; -- el kit se borró completo
  end if;
  select coalesce(sum(i.cantidad), 0), count(distinct p.aliado_id), count(*) filter (where p.aliado_id <> v_aliado)
    into total, aliados, ajenos
    from public.kits_prearmados_items i join public.productos p on p.id = i.producto_id
    where i.kit_id = k;
  if total <> 6 or aliados > 1 or ajenos > 0 then
    raise exception 'El kit % debe tener 6 botellas de su mismo aliado (tiene %, de % aliados)', k, total, aliados;
  end if;
  return null;
end $$;

-- Revisión (solo lectura): cada kit prearmado activo debe salir con 6 botellas y 1 aliado.
-- select k.slug, sum(i.cantidad) as botellas, count(distinct p.aliado_id) as aliados
-- from public.kits_prearmados k join public.kits_prearmados_items i on i.kit_id = k.id
-- join public.productos p on p.id = i.producto_id group by k.slug order by k.slug;

-- ======================================================================
-- 20261202000000_compras.sql
-- ======================================================================
-- Carrito con varios aliados (Etapa 2, 1 dic 2026). Una compra = un pago y un apartado; dentro, un pedido por aliado
-- (cada aliado prepara y envía lo suyo y ve solo su pedido). Los pedidos de una compra comparten compra_id, la llave
-- del apartado y la orden de Mercado Pago. Un pedido de antes es una compra de un solo pedido (compra_id = id).
-- Se puede correr más de una vez.

-- 1. compra_id en cada pedido.
alter table public.pedidos add column if not exists compra_id uuid;
update public.pedidos set compra_id = id where compra_id is null;
alter table public.pedidos alter column compra_id set not null;
create index if not exists pedidos_compra_idx on public.pedidos (compra_id);

-- 2. Una orden de Mercado Pago puede cubrir varios pedidos (los de una compra): el índice deja de ser único.
drop index if exists public.pedidos_mp_order_idx;
create index if not exists pedidos_mp_order_idx on public.pedidos (mp_order_id) where mp_order_id is not null;

-- 3. Usos de un código: se cuentan por compra; p_excluir es la compra que se está revisando.
create or replace function public._codigo_motivo(p_codigo uuid, p_excluir uuid, p_email text, p_kits integer, p_vigencia boolean) returns text
language plpgsql stable as $$
declare
  c record;
  n integer;
begin
  select * into c from public.codigos_descuento where id = p_codigo;
  if c.id is null then
    return 'no_existe';
  end if;
  if p_vigencia then
    if not c.activo then return 'pausado'; end if;
    if c.inicia_at > now() then return 'programado'; end if;
    if c.termina_at is not null and c.termina_at <= now() then return 'vencido'; end if;
    if c.min_kits is not null and coalesce(p_kits, 0) < c.min_kits then return 'min_kits'; end if;
  end if;
  if c.usos_max is not null then
    select count(distinct compra_id) into n from public.pedidos
    where codigo_id = p_codigo and (p_excluir is null or compra_id <> p_excluir)
      and (estado in ('pagado', 'preparando', 'enviado', 'entregado') or (estado = 'pendiente_pago' and reserva_expira_at > now()));
    if n >= c.usos_max then return 'agotado'; end if;
  end if;
  if nullif(p_email, '') is not null then
    if c.usos_por_cliente is not null then
      select count(distinct compra_id) into n from public.pedidos
      where codigo_id = p_codigo and (p_excluir is null or compra_id <> p_excluir) and lower(cliente_email) = lower(p_email)
        and (estado in ('pagado', 'preparando', 'enviado', 'entregado') or (estado = 'pendiente_pago' and reserva_expira_at > now()));
      if n >= c.usos_por_cliente then return 'usado'; end if;
    end if;
    if c.solo_primera_compra and exists (
      select 1 from public.pedidos
      where lower(cliente_email) = lower(p_email) and (p_excluir is null or compra_id <> p_excluir)
        and estado in ('pagado', 'preparando', 'enviado', 'entregado')
    ) then
      return 'primera_compra';
    end if;
  end if;
  return null;
end $$;
revoke all on function public._codigo_motivo(uuid, uuid, text, integer, boolean) from public, anon, authenticated;
grant execute on function public._codigo_motivo(uuid, uuid, text, integer, boolean) to service_role;

-- 4. Crear pedido: igual que en 20261106000000_descuentos.sql, más compra_id (y el código revisado por compra).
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
    codigo_id, codigo, descuento_centavos, compra_id
  )
  select (p->>'aliado_id')::uuid, 'pendiente_pago', coalesce((p->>'prueba')::boolean, false), p->>'cliente_nombre',
    p->>'cliente_email', p->>'cliente_telefono', p->>'calle', p->>'colonia', p->>'codigo_postal', p->>'ciudad',
    p->>'estado_mx', nullif(p->>'referencias', ''), nullif(p->>'recibe', ''), coalesce((p->>'factura')::boolean, false),
    coalesce((p->>'promos')::boolean, false), nullif(p->>'origen', ''), (p->>'subtotal_centavos')::integer,
    (p->>'envio_centavos')::integer, (p->>'total_centavos')::integer, (p->>'comision_bps')::integer,
    (p->>'comision_centavos')::integer, (p->>'aliado_centavos')::integer, coalesce(p->>'modelo', 'comision'),
    (p->>'comision_mp_centavos')::integer, null, nullif(p->>'reserva_token_hash', ''),
    v_codigo, case when v_codigo is null then null else upper(p->>'codigo') end, coalesce(nullif(p->>'descuento_centavos', '')::integer, 0), v_compra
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
  update public.pedidos set kits = v_pos where pedidos.id = v_id;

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

-- 5. Renovar el apartado: los usos del código se cuentan por compra.
create or replace function public.renovar_apartado(p_pedido uuid, p_token_hash text, p_minutos integer, p_max integer)
returns table (reserva_expira_at timestamptz, renovaciones integer)
language plpgsql as $$
#variable_conflict use_column
declare
  v record;
  v_faltan jsonb;
  v_expira timestamptz := now() + make_interval(mins => p_minutos);
  v_motivo text;
begin
  select * into v from public.pedidos where id = p_pedido for update;
  if v.id is null or v.estado <> 'pendiente_pago' or v.reserva_token_hash is null or v.reserva_token_hash <> p_token_hash then
    raise exception 'apartado_invalido';
  end if;
  if v.reserva_renovaciones >= p_max then
    raise exception 'limite_renovaciones';
  end if;
  -- Con código: el descuento se respeta, pero sus usos se vuelven a contar (el apartado vencido ya no los guardaba).
  if v.codigo_id is not null then
    perform 1 from public.codigos_descuento where id = v.codigo_id for update;
    v_motivo := public._codigo_motivo(v.codigo_id, v.compra_id, v.cliente_email, v.kits, false);
    if v_motivo is not null then
      raise exception 'codigo_invalido' using detail = v_motivo;
    end if;
  end if;
  v_faltan := public._inventario_faltantes(public._pedido_botellas(p_pedido), p_pedido);
  if jsonb_array_length(v_faltan) > 0 then
    raise exception 'sin_existencias' using detail = v_faltan::text;
  end if;
  update public.pedidos set reserva_expira_at = v_expira, reserva_renovaciones = v.reserva_renovaciones + 1, updated_at = now() where id = p_pedido;
  insert into public.pedido_eventos (pedido_id, tipo, detalle)
  values (p_pedido, 'inventario', 'Apartado renovado (' || (v.reserva_renovaciones + 1) || ' de ' || p_max || ')');
  return query select v_expira, (v.reserva_renovaciones + 1)::integer;
end $$;
revoke all on function public.renovar_apartado(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.renovar_apartado(uuid, text, integer, integer) to service_role;

-- 6. Crear una compra: todos sus pedidos en una sola transacción (si uno falla, no se crea ninguno).
--    p_pedidos: [{pedido, kits}] con el mismo compra_id; mismas reglas que crear_pedido.
create or replace function public.crear_compra(p_pedidos jsonb, p_evento jsonb)
returns table (pedido_id uuid, pedido_folio text, cambios jsonb, reserva_expira_at timestamptz)
language plpgsql as $$
declare
  v_parte jsonb;
begin
  if jsonb_array_length(p_pedidos) = 0 then
    raise exception 'compra_vacia';
  end if;
  for v_parte in select * from jsonb_array_elements(p_pedidos) loop
    return query select * from public.crear_pedido(v_parte->'pedido', v_parte->'kits', p_evento);
  end loop;
end $$;
revoke all on function public.crear_compra(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crear_compra(jsonb, jsonb) to service_role;

-- 7. Asegurar las botellas de toda la compra antes de cobrar (todas o ninguna).
create or replace function public.asegurar_compra(p_compra uuid, p_minutos integer) returns timestamptz
language plpgsql as $$
declare
  v_id uuid;
  v_expira timestamptz;
  v_min timestamptz;
begin
  for v_id in select id from public.pedidos where compra_id = p_compra order by folio loop
    v_expira := public.asegurar_apartado(v_id, p_minutos);
    v_min := least(coalesce(v_min, v_expira), v_expira);
  end loop;
  if v_min is null then
    raise exception 'estado_invalido';
  end if;
  return v_min;
end $$;
revoke all on function public.asegurar_compra(uuid, integer) from public, anon, authenticated;
grant execute on function public.asegurar_compra(uuid, integer) to service_role;

-- 8. Pago aprobado de una compra: descuenta las botellas y confirma cada pedido pendiente, todo en una transacción.
--    Cada pedido registra su propio pago (su monto) con la misma referencia de Mercado Pago.
create or replace function public.confirmar_compra(p_compra uuid, p_pago jsonb, p_evento jsonb) returns jsonb
language plpgsql as $$
declare
  v_id uuid;
  v_cambios jsonb := '[]'::jsonb;
  v_n integer := 0;
begin
  for v_id in select id from public.pedidos where compra_id = p_compra and estado = 'pendiente_pago' order by folio for update loop
    v_cambios := v_cambios || public.confirmar_pago(v_id, p_pago, p_evento);
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then
    raise exception 'estado_invalido';
  end if;
  return v_cambios;
end $$;
revoke all on function public.confirmar_compra(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.confirmar_compra(uuid, jsonb, jsonb) to service_role;

-- ======================================================================
-- 20261203000000_alta_aliados.sql
-- ======================================================================
-- Alta de aliados desde el panel (Etapa 3, 1 dic 2026). El perfil de sabor de cada vino (Quiz IA y Wine Scan) se
-- captura en el panel y vive en wine_profiles; Wine Scan necesita además las uvas y el país para comparar.
-- Solo agrega columnas. Se puede correr más de una vez.

alter table public.wine_profiles add column if not exists uvas text[] not null default '{}';
alter table public.wine_profiles add column if not exists pais text check (pais is null or char_length(pais) <= 60);
-- Texto corto para Wine Scan ("Es un tinto de…"). Si está vacío se usa la descripción del vino.
alter table public.wine_profiles add column if not exists argumento text check (argumento is null or char_length(argumento) <= 400);

-- ======================================================================
-- 20261204000000_bajas.sql
-- ======================================================================
-- Bajas desde el panel (1 dic 2026): suspender, dar de baja o eliminar un aliado, y eliminar un vino.
-- - Suspender (ya existía): aliados.activo = false. Deja de verse en la tienda; se reactiva cuando se quiera.
-- - Dar de baja: además se marca baja_at, se cierra el acceso de su gente y se ocultan sus vinos y kits. Su historial
--   (pedidos, pagos, transferencias) se conserva.
-- - Eliminar: borra al aliado y todo lo suyo, solo si nunca tuvo pedidos ni transferencias.
-- - Eliminar un vino: solo si nunca se vendió ni se apartó y no está en un kit prearmado; si no, se oculta.
-- Solo el servidor (secret key) puede ejecutar estas funciones. Se puede correr más de una vez.

alter table public.aliados add column if not exists baja_at timestamptz;

create or replace function public.admin_eliminar_aliado(p_aliado uuid) returns void
language plpgsql as $$
begin
  perform 1 from public.aliados where id = p_aliado for update;
  if not found then
    raise exception 'no_existe';
  end if;
  if exists (select 1 from public.pedidos where aliado_id = p_aliado) then
    raise exception 'tiene_pedidos';
  end if;
  if exists (select 1 from public.transferencias where aliado_id = p_aliado) then
    raise exception 'tiene_transferencias';
  end if;
  delete from public.kits_prearmados where aliado_id = p_aliado; -- sus botellas se borran en cascada
  delete from public.wine_profiles where slug in (select slug from public.productos where aliado_id = p_aliado);
  delete from public.productos where aliado_id = p_aliado; -- sus movimientos de inventario, en cascada
  delete from public.admin_usuarios where aliado_id = p_aliado; -- sus sesiones, en cascada
  delete from public.aliados where id = p_aliado; -- configuración, datos privados, grupos y reglas, en cascada
end $$;
revoke all on function public.admin_eliminar_aliado(uuid) from public, anon, authenticated;
grant execute on function public.admin_eliminar_aliado(uuid) to service_role;

create or replace function public.admin_eliminar_producto(p_producto uuid) returns text
language plpgsql as $$
declare
  v_slug text;
begin
  select slug into v_slug from public.productos where id = p_producto for update;
  if v_slug is null then
    raise exception 'no_existe';
  end if;
  if exists (select 1 from public.pedido_items where producto_id = p_producto) then
    raise exception 'tiene_ventas';
  end if;
  if exists (select 1 from public.kits_prearmados_items where producto_id = p_producto) then
    raise exception 'en_kit';
  end if;
  delete from public.wine_profiles where slug = v_slug;
  delete from public.productos where id = p_producto;
  return v_slug;
end $$;
revoke all on function public.admin_eliminar_producto(uuid) from public, anon, authenticated;
grant execute on function public.admin_eliminar_producto(uuid) to service_role;

-- ======================================================================
-- 20261205000000_narrativa.sql
-- ======================================================================
-- Narrativa de selecciones de distintas regiones (Etapa 4, 1 dic 2026). Solo textos: las introducciones de las
-- categorías ya no hablan de grupos de botellas y la marquesina deja de decir "vino italiano". Se puede repetir.

update public.categorias set nombre = 'Blancos y rosados',
  intro = 'Blancos frescos, con fruta, cítricos y flores, y rosados ligeros. Combínalos con cualquier otro vino de su selección.'
where slug = 'blancos-rosado';
update public.categorias set
  intro = 'Tintos para todos los días y otros de más cuerpo y carácter. Combínalos con cualquier otro vino de su selección.'
where slug = 'tintos';
update public.categorias set
  intro = 'Burbuja fina, fruta y flores, para celebrar o para la mesa. Combínalos con cualquier otro vino de su selección.'
where slug = 'espumosos';

-- La marquesina se edita en el panel (Marquesina y anuncios); esto solo cambia el mensaje original si sigue igual.
update public.anuncios set texto = 'Selecciones de vino de distintas regiones'
where texto = 'Vino italiano de Véneto, Piamonte, Abruzzo y Puglia';

-- Que la API vea las funciones nuevas al momento.
notify pgrst, 'reload schema';
