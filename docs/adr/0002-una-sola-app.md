# 0002 — Una sola app web con áreas por ruta

- **Estado:** aceptada
- **Fecha:** 2026-11-27

## Contexto

Hay cinco públicos: clientes de la tienda, clientes en la mesa, admin, cocina y caja. Podríamos hacer una
app por público, pero son dos personas y el contrato entrega interfaces como aplicación web (cláusula 2.3 i).

## Decisión

Una sola app (Vite + React) con áreas por ruta: tienda en `/`, mesa en `/mesa/:tableId`, `/admin`, `/cocina`
y `/caja`. Cada área se carga por separado (code splitting) y la protege su rol (`AREA_ACCESS`). Un solo
despliegue en Firebase Hosting.

## Consecuencias

- Un solo sistema de diseño, una sola capa de datos y un solo pipeline.
- Quien entra por el QR de la mesa no descarga el código del admin.
- Si algún día una pantalla necesita vivir aparte (por ejemplo, la de cocina en modo kiosco), se separa
  sin tocar `shared/`.
