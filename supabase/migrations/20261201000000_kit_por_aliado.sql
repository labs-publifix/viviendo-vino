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
