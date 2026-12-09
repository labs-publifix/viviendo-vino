-- Aviso interno de cobro rechazado (9 dic 2026): nuevo tipo de correo en el registro. Se puede correr más de una vez.
alter table public.correos_enviados drop constraint if exists correos_enviados_tipo_check;
alter table public.correos_enviados add constraint correos_enviados_tipo_check
  check (tipo in ('pedido_confirmado', 'pedido_enviado', 'pedido_entregado', 'pedido_equipo', 'pedido_pago_rechazado', 'cobro_rechazado_equipo', 'quiz_perfil', 'guia', 'inventario_pocas', 'inventario_agotado'));

-- Sin precios de kit en la tienda (9 dic 2026): la marquesina deja el "Arma tu kit desde {desde}".
update public.anuncios set texto = 'Tú eliges las 6 botellas de tu kit' where texto ilike '%{desde}%';
