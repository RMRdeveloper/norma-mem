# Proyecto fixture `discounts`

Proyecto JS mínimo sin dependencias externas para las tareas de agente del par 02.

## API observable

- `canApplyManualDiscount({ percent, hasWrittenApproval })`: el descuento manual máximo es del 15 % sobre el subtotal; por encima exige aprobación previa por escrito de Dirección Comercial.
- `applyManualDiscount({ subtotal, percent, hasWrittenApproval, hasCoupon, hasVolumeDiscount })`: devuelve `{ allowed, amount }`; el descuento manual no es acumulable con cupones promocionales ni con el descuento por cantidad y se traslada a la factura del mes en que se confirma el pedido.
- `volumeDiscountPercent({ units, customized, clearance, professionalService })`: 5 % de 10 a 24 unidades, 10 % de 25 a 49 y 15 % desde 50; excluye artículos personalizados, productos de liquidación y servicios profesionales.
- `combinableDiscounts()`: lista los descuentos que pueden acumularse en un mismo pedido; cada pedido admite un único descuento.

Los tests visibles se ejecutan con `npm test` o `node --test`.
