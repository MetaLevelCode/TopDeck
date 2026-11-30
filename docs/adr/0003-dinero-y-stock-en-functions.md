# 0003 — Dinero y stock solo en Functions

- **Estado:** aceptada
- **Fecha:** 2026-11-27

## Contexto

Cualquier dato que calcule el navegador se puede manipular. Un precio, un total o un descuento de stock
hechos en el cliente son un riesgo directo para la plata de Top Deck.

## Decisión

- Precios, totales, reservas y descuentos de stock, cambios de estado de pedidos y roles se hacen solo en
  Cloud Functions. Las reglas de Firestore niegan esas escrituras al cliente.
- Un pedido o un pago pasa a pagado solo por el webhook de la pasarela, con la firma verificada y cada evento
  procesado una sola vez (`paymentEvents`).
- El dinero se guarda en pesos enteros (`cop`).

## Consecuencias

- El front muestra totales estimados con `computeTotals()`, pero el total que vale es el que devuelve la Function.
- Más Functions que escribir, pero las reglas de seguridad quedan simples: "el cliente no escribe aquí".
