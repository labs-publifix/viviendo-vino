-- Alta de aliados desde el panel (Etapa 3, 1 dic 2026). El perfil de sabor de cada vino (Quiz IA y Wine Scan) se
-- captura en el panel y vive en wine_profiles; Wine Scan necesita además las uvas y el país para comparar.
-- Solo agrega columnas. Se puede correr más de una vez.

alter table public.wine_profiles add column if not exists uvas text[] not null default '{}';
alter table public.wine_profiles add column if not exists pais text check (pais is null or char_length(pais) <= 60);
-- Texto corto para Wine Scan ("Es un tinto de…"). Si está vacío se usa la descripción del vino.
alter table public.wine_profiles add column if not exists argumento text check (argumento is null or char_length(argumento) <= 400);
