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

notify pgrst, 'reload schema';
