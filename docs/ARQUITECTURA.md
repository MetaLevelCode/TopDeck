# Arquitectura — Top Deck

Plataforma de tienda virtual, inventario y cocina para Top Deck (contrato del 23 de noviembre de 2026).
Este documento resume las decisiones; el detalle vive en el código de [`shared/`](../shared/src), que es la
fuente de verdad. Si este documento y `shared/` no coinciden, manda `shared/`. Qué es ese contrato de datos y
cómo se cambia está en [CONTRATO_DE_DATOS.md](CONTRATO_DE_DATOS.md).

## Piezas

| Pieza | Qué es | Dueño |
| --- | --- | --- |
| `web/` | Una sola app Vite + React + Tailwind, con áreas por ruta | Baquero |
| `functions/` | Cloud Functions en TypeScript: todo lo que toca dinero, stock o roles | Guerra |
| `shared/` | Tipos, esquemas zod, roles, estados y contratos de las Functions | Los dos (PR aprobado por ambos) |
| Firebase | Auth, Firestore, Storage, Functions y Hosting, en la cuenta del cliente | Guerra |

Los tres son workspaces de npm. Cómo se corren en local, con los emuladores y datos de ejemplo, está en
[DESARROLLO.md](DESARROLLO.md).

## Roles

| Rol | Cómo se obtiene | Qué hace |
| --- | --- | --- |
| `admin` | Custom claim `role: 'admin'` | Todo |
| `cajero` | Custom claim | Ve pedidos de cocina, registra pagos en efectivo, cierra la caja |
| `cocina` | Custom claim | Ve y mueve pedidos de cocina, marca platos agotados |
| `cliente` | Sin claim (incluye las sesiones anónimas de las mesas) | Compra, ve sus pedidos, pide desde la mesa |

La matriz completa está en [`roles.ts`](../shared/src/roles.ts) (`CAPABILITIES_BY_ROLE`). Los roles solo
los asigna la Function `setUserRole`; el primer admin se crea con `npm run make-admin` (ver [DESARROLLO.md](DESARROLLO.md#roles-y-reglas)).

## Modelo de datos (Firestore)

| Colección | Qué guarda | Quién escribe |
| --- | --- | --- |
| `users/{uid}` | Perfil y espejo del rol | El usuario (perfil); `setUserRole` (rol) |
| `products/{id}` | Producto: single, sellado, bundle o consumible | Admin |
| `products/{id}/variants/{id}` | Precio y stock por condición, idioma y acabado | Admin (precio); Functions (stock) |
| `inventoryMovements/{id}` | Libro de movimientos de stock | Solo Functions |
| `shippingZones/{id}` | Tarifas de envío del cliente | Admin |
| `orders/{id}` | Pedidos de la tienda | Solo Functions |
| `payments/{id}` | Cobros en la pasarela | Solo Functions |
| `paymentEvents/{id}` | Eventos de webhook ya procesados (idempotencia) | Solo Functions |
| `membershipPlans/{id}` · `memberships/{id}` | Planes y membresías compradas | Admin · Functions |
| `menuCategories/{id}` · `menuItems/{id}` | Menú del café | Admin (cocina solo marca agotado) |
| `tables/{id}` | Mesas y token del QR | Admin |
| `kitchenOrders/{id}` | Pedidos de cocina | Solo Functions |
| `cashClosings/{fecha}` | Cierre de caja diario | Solo Functions |
| `dailyStats/{fecha}` | Agregados de ventas por día | Solo Functions |
| `counters/{id}` | Consecutivos de pedidos | Solo Functions |

Nombres en [`collections.ts`](../shared/src/collections.ts); esquemas en el archivo de cada módulo.

## Estados

**Pedido de tienda** ([`orders.ts`](../shared/src/orders.ts)):
`pendiente_pago` → `pagado` → `preparando` → `enviado` → `entregado`, con salidas a `cancelado` y `expirado`.
Solo el webhook marca `pagado`. Un pedido sin pagar vence a los 30 minutos y libera su stock.

**Pedido de cocina** ([`kitchen.ts`](../shared/src/kitchen.ts)):
`en_espera` → `en_preparacion` → `listo` → `entregado` (los estados del contrato). Los pedidos pagados por
pasarela entran antes en `pendiente_pago` y pasan a cocina cuando el pago se aprueba; los de efectivo
entran directo y se cobran en caja.

**Pago** ([`payments.ts`](../shared/src/payments.ts)): solo el sistema lo mueve.

Las tres máquinas definen quién puede hacer cada transición; el front usa `nextStatuses()` para pintar los botones
y las Functions usan `canTransition()` para validarlas.

## Functions que llama el front

Definidas con su `request` y `response` en [`callables.ts`](../shared/src/callables.ts):
`setUserRole`, `createOrder`, `cancelOrder`, `updateOrderStatus`, `adjustInventory`, `importInventoryCsv`,
`createKitchenOrder`, `updateKitchenOrderStatus`, `registerCashPayment`, `closeCashDay`, `purchaseMembership`.
Además, un endpoint HTTP para el webhook de la pasarela en `/webhooks/pagos`.

Cada una se declara con `contractCall` ([`functions/src/lib/contract.ts`](../functions/src/lib/contract.ts)),
que valida la entrada con el contrato y responde `invalid-argument` con los campos que fallaron.

## Rutas del front

Definidas en [`routes.ts`](../shared/src/routes.ts):

| Área | Rutas | Acceso |
| --- | --- | --- |
| Tienda | `/`, `/catalogo`, `/producto/:slug`, `/carrito`, `/checkout`, `/pedidos`, `/membresia`… | Público (login para comprar) |
| Mesa | `/mesa/:tableId?t=<token>` | Público, sesión anónima |
| Admin | `/admin/...` | `admin` |
| Cocina | `/cocina` | `cocina`, `admin` |
| Caja | `/caja` | `cajero`, `admin` |

## Convenciones

- **Dinero:** pesos colombianos en enteros (`cop`). Nada de decimales.
- **Fechas del negocio:** el día de caja y de estadísticas es el de Colombia (`toBusinessDate`), no el de UTC.
- **Búsqueda:** Firestore no busca texto. Cada producto guarda `searchTokens` (prefijos normalizados) y el front
  consulta con `array-contains` usando `searchKey()`.
- **Stock:** solo cambia con `applyMovement()` dentro de una transacción, y cada cambio deja un movimiento.

## Decisiones (ADR)

- [0001 — Firebase como backend](adr/0001-firebase.md)
- [0002 — Una sola app web con áreas por ruta](adr/0002-una-sola-app.md)
- [0003 — Dinero y stock solo en Functions](adr/0003-dinero-y-stock-en-functions.md)
- [0004 — Inventario como libro de movimientos](adr/0004-inventario-libro-de-movimientos.md)

## Por confirmar

- Región de Firebase: `us-east1` o `southamerica-east1`. La ubicación de Firestore no se puede cambiar después,
  así que se decide al crear el proyecto en la cuenta del cliente, midiendo la latencia desde Pereira con ese
  proyecto (gcping.com, la herramienta pública para medirla, cerró).
- Si cocina puede marcar platos agotados (propuesto: sí, y así quedan las reglas) y si cajero ve estadísticas (propuesto: no).
- 30 minutos de reserva para pedidos sin pagar.
- "Recoger en tienda" como zona de envío con costo 0, si el cliente lo quiere.
