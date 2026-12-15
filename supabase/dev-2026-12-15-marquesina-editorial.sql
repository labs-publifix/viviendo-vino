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
