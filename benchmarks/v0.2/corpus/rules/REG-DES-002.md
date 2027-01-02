---
id: REG-DES-002
title: "Descuento por cantidad: tramos y exclusiones"
status: active
version: 1
owner: "Ventas"
tags:
  - "descuentos"
  - "cantidad"
  - "tramos"
scope:
  - "ventas"
  - "catalogo"
relations:
  - type: exception_to
    target: REG-DES-001
updated_at: "2027-01-01"
approved_by: "Fixture Bot"
---

El descuento por cantidad depende del número de unidades del mismo producto: un 5 % de 10 a 24 unidades, un 10 % de 25 a 49 unidades y un 15 % desde 50 unidades. El tramo máximo se obtiene al comprar cincuenta unidades o más.

Quedan fuera los artículos personalizados, los productos de liquidación y los servicios profesionales. El beneficio solo se aplica a referencias estándar del catálogo vigente.

El descuento por cantidad no se acumula con el descuento manual ni con cupones promocionales. Cada pedido admite un único descuento.

El tramo se calcula por referencia y por pedido, y no por el acumulado anual del cliente. Las unidades que se den de baja se restan del cómputo del pedido en curso sin efecto retroactivo sobre otros pedidos.
