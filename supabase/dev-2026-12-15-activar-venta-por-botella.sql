-- Venta por botella, F2 (15 dic 2026): enciende la venta por botella y cambia la marquesina.
-- Solo para dev/staging. Se puede correr más de una vez.
update public.configuracion_envios set venta_por_botella = true;

update public.anuncios set texto = 'Desde 1 botella, de la selección que quieras'
where texto = 'Kits de 6 botellas con envío incluido';
update public.anuncios set texto = 'Envío gratis desde $2,000 por selección'
where texto = 'Tú eliges las 6 botellas de tu kit';
update public.anuncios set texto = 'Mezcla vinos de distintas selecciones en un solo pago'
where texto = 'Repite las botellas que quieras';

notify pgrst, 'reload schema';
