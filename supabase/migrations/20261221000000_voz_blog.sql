-- La voz de Rafa en el blog (16 dic 2026): las escuchas que empiezan dentro de un artículo se miden con origen "blog".
-- Se puede correr más de una vez.
alter table public.voz_eventos drop constraint if exists voz_eventos_origen_check;
alter table public.voz_eventos add constraint voz_eventos_origen_check
  check (origen is null or origen in ('tarjeta', 'foto', 'ficha', 'reproductor', 'sistema', 'blog'));

notify pgrst, 'reload schema';
