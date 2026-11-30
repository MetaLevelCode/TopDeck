# 0001 — Firebase como backend

- **Estado:** aceptada
- **Fecha:** 2026-11-27

## Contexto

El Módulo B0 pide base de datos central, API, autenticación con 4 roles, tiempo real para que los pedidos
lleguen a cocina, despliegue y copias de seguridad. Los servicios de terceros los contrata y paga el cliente
a su nombre (cláusula 5), así que el costo mensual importa. Somos dos personas.

## Decisión

Usamos Firebase: Auth (con custom claims para los roles), Firestore (datos y tiempo real), Cloud Functions
(lógica de negocio y webhooks), Storage (fotos, videos y CSV) y Hosting. En desarrollo trabajamos contra
el Emulator Suite, sin cuenta del cliente.

## Consecuencias

- El tiempo real de cocina y mesa sale de `onSnapshot`, sin servidor propio.
- Las Functions exigen el plan Blaze: el cliente debe poner su tarjeta en su proyecto.
- Firestore no busca texto: usamos prefijos normalizados (`searchTokens`). Si el catálogo crece mucho, se
  evalúa Typesense o Algolia como costo del cliente.
- Las estadísticas se calculan con agregados diarios (`dailyStats`), no con consultas sobre todos los pedidos.
