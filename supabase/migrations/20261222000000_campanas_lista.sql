-- Campañas a la lista de espera que se mandan a mano (16 dic 2026): "c1" Desde 1 botella y "c2" Cuatro para empezar.
-- Se registran en la misma tabla que la secuencia de lanzamiento, así nadie recibe dos veces el mismo correo.
alter table public.waitlist_email_sends drop constraint if exists waitlist_email_sends_step_allowed;
alter table public.waitlist_email_sends add constraint waitlist_email_sends_step_allowed
  check (step in ('e2', 'e3', 'e4', 'e5', 'e6', 'c1', 'c2'));
notify pgrst, 'reload schema';
