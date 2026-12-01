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
