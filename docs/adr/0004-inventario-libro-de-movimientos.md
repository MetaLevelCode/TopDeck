# 0004 — Inventario como libro de movimientos

- **Estado:** aceptada
- **Fecha:** 2026-11-27

## Contexto

El contrato pide stock por variante, entradas, ajustes y alertas de stock bajo. Si el stock se edita como un
número suelto, nadie sabe después por qué cambió, y dos compras al mismo tiempo pueden vender la misma carta.

## Decisión

- Cada cambio de stock es un documento en `inventoryMovements`: entrada, ajuste, reserva, liberación o venta.
- La variante guarda `stock` y `reserved` como contadores, que se actualizan en la misma transacción que el
  movimiento, siempre con `applyMovement()`.
- Comprar reserva unidades; pagar las convierte en venta; cancelar o vencer las libera.

## Consecuencias

- El stock es auditable: se puede reconstruir sumando movimientos.
- Dos compradores no pueden apartar la última unidad: la transacción de Firestore lo impide.
- Las alertas de stock bajo miran lo disponible (`stock − reserved`), no el stock bruto.
