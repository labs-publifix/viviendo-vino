# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Adultos mexicanos (18+) que toman vino con curiosidad y quieren aprender, sin solemnidad. Llegan sobre todo desde Instagram (@viviendovino, ~30 mil seguidores) y compran desde el celular. Su trabajo: elegir una botella (o varias) que les guste, sin miedo a equivocarse y sin sorpresas de envío.

## Product Purpose
Tienda en línea de vinos elegidos por Rafa Aguirre, desde 1 botella y de las selecciones de varios aliados (modelo vigente desde el 15 dic 2026). El envío se cobra por selección y es gratis desde el umbral configurado en el panel. Éxito: el cliente encuentra su vino, paga de contado y vuelve a comprar.

## Positioning
Curaduría con nombre y voz: Rafa elige cada vino y explica por qué en un audio. Comprar desde 1 botella, con ayuda para decidir (quiz y Wine Scan).

## Operating Context
- Viviendo Vino es solo canal de venta: el stock y el envío son de un aliado en Córdoba, Veracruz; el aliado factura si el cliente lo pide.
- Cobro con la integración estándar de Mercado Pago en la cuenta de Rafael Aguirre (fase posterior); comisión de 10% del neto.
- Atención por WhatsApp e Instagram.

## Capabilities and Constraints
- Venta desde 1 botella, con tope por compra. Se mezclan selecciones en un solo carrito y un solo pago; sale un envío por selección. Los kits prearmados son combinaciones opcionales. No usar "kit de 6", "arma tu kit" ni "envío incluido" en textos nuevos. Sin meses sin intereses (R5). Solo mayores de 18 (R10).
- Catálogo inicial: 19 etiquetas italianas, $300 a $1,435 por botella (fuente: catalogo-inicial.json).
- Preparado desde el modelo de datos para varios aliados y botellas sueltas (no se venden en fase 1).
- Fuera de esta fase: pagos, pedidos, correos de pedido, cuentas, panel del aliado, analítica.
- Indefinido: zonas y plazos de entrega, licencia y quién figura como vendedor, leyenda legal definitiva.

## Brand Commitments
- Manual de identidad 2026 (`Viviendo Vino — Manual de identidad 2026.pdf`): es la autoridad de diseño y voz.
- Logotipo intocable; la caligrafía vive solo dentro del logotipo. Archivos en `public/brand/` y kit de favicons en `public/`.
- Voz: tuteo, español de México, dato antes que adjetivo, frases cortas, sin superlativos ni clichés de maridaje; evitar "exclusivo", "selecto", "premium", "el mejor".

## Evidence on Hand
- Catálogo real con precios y descripciones del aliado (texto fuente, se reescribe en voz de marca): `catalogo-inicial.json`.
- No hay fotografías de producto todavía (placeholders). No hay reseñas, testimonios ni premios con concurso/año confirmados: no se inventan.

## Product Principles
1. Siempre hay un paso siguiente a la vista: agregar, ver el carrito o ver todos los vinos.
2. El costo del envío y lo que falta para que sea gratis se ven antes de pagar.
3. Explicar el vino en 5 segundos: un dato y una opinión por etiqueta.
4. Móvil primero: todo se puede hacer con el pulgar.
5. Nunca bloquear la navegación; la mayoría de edad se verifica en el checkout.

## Accessibility & Inclusion
WCAG AA: contraste AA, cuerpo mínimo 16 px, foco visible en carmín, navegación completa por teclado en armador y carrito, respeto de prefers-reduced-motion.
