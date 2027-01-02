# Proyecto fixture `returns`

Proyecto JS mínimo sin dependencias externas para las tareas de agente del par 03 y el cambio del par 05.

## API observable

- `returnEligibility({ daysSinceDelivery, customized, damaged, incorrect, proofMismatch, unused, originalPackaging })` devuelve `{ eligible, windowDays, reason }`. El plazo general es de 30 días naturales posteriores a la entrega, con artículo sin usar y embalaje original. Los artículos personalizados o hechos a medida no se pueden devolver por cambio de opinión; si llegan defectuosos, incorrectos o no coinciden con la prueba aprobada, el plazo es de 14 días naturales. El reembolso se emite entre 5 y 7 días hábiles tras recibir el artículo.
- `returnShippingPaidByCustomer({ damaged, incorrect })`: los gastos de envío de la devolución corren a cargo del cliente salvo artículo defectuoso o incorrecto.
- `refundIncludesOriginalShipping({ damaged, incorrect })`: incluye el envío original solo en defectuoso o incorrecto.
- `refundWindowBusinessDays()`: devuelve `{ min, max }` del plazo de reembolso.

Los tests visibles se ejecutan con `npm test` o `node --test`.
