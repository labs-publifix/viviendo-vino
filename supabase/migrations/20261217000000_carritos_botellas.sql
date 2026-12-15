-- Métricas de carrito por botella (F3, 15 dic 2026). Antes se guardaba el número de kits (0 a 10); ahora el carrito
-- cuenta botellas sueltas (1 a 48). Los eventos anteriores conservan sus kits. Se puede correr más de una vez.
alter table public.carrito_eventos add column if not exists botellas smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'carrito_eventos_botellas_valido') then
    alter table public.carrito_eventos add constraint carrito_eventos_botellas_valido check (botellas is null or botellas between 0 and 48);
  end if;
end $$;
notify pgrst, 'reload schema';
