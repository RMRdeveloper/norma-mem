# Proyecto fixture `billing`

Proyecto JS mínimo sin dependencias externas para las tareas de agente del par 01 y el hueco del par 04.

## API observable

- `lastBusinessDayOfMonth(year, month)` devuelve la fecha ISO `YYYY-MM-DD` del último día laborable (lunes a viernes) del mes indicado.
- `invoiceSchedule({ year, annualPrepaid, writtenMonthlyRequest })` devuelve las fechas ISO de facturación del año. Los servicios recurrentes se facturan el último día hábil de cada mes. Un contrato anual prepagado recibe una sola factura el 1 de enero del año natural salvo que exista solicitud escrita de facturación mensual; en ese caso la excepción deja de aplicarse y la facturación pasa a ser mensual. Una cancelación anticipada del contrato anual no genera factura de abono y el importe prepagado no se reembolsa.
- `creditNoteOnAnnualCancellation()` indica si una cancelación anual anticipada genera factura de abono.

Los tests visibles se ejecutan con `npm test` o `node --test`.
