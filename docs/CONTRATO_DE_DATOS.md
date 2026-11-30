# Contrato de datos

El contrato de datos es el acuerdo entre el front (`web/`, Baquero) y el back (`functions/`, Guerra) sobre la forma
de todo lo que viaja entre los dos: qué manda cada pantalla, qué devuelve cada Function, cómo se llaman las
colecciones, qué estados existen y quién puede moverlos.

No es un documento: es código. Vive en el paquete [`shared/`](../shared/src/index.ts) (`@topdeck/shared`) y lo
importan los dos lados. Si alguno se sale del acuerdo, TypeScript marca el error antes de que corra nada.

- **Repositorio:** [MetaLevelCode/TopDeck](https://github.com/MetaLevelCode/TopDeck)
- **Paquete:** [`shared/`](../shared)
- **Verificación:** `npm run shared:check` (typecheck y tests)

## Por qué existe

Front y back se construyen al mismo tiempo y por separado. Sin un acuerdo escrito, cada uno se imagina distinto lo
que viaja entre los dos, y el error aparece al integrar, cuando ya está todo construido:

```ts
// El front manda...
{ zonaEnvio: 'pereira', productos: [{ id: 'abc', cant: 2 }] }
// ...y la Function espera
{ shippingZoneId: 'pereira', items: [{ productId: 'abc', variantId: 'v1', quantity: 2 }] }
```

Con el contrato, los dos escriben contra el mismo esquema y esto no compila.

## Qué fija

| Archivo | Qué fija | Quién lo usa |
| --- | --- | --- |
| [`callables.ts`](../shared/src/callables.ts) | Qué manda y qué devuelve cada una de las 11 Functions | Front para llamar, back para validar |
| [`collections.ts`](../shared/src/collections.ts) | Nombres de colecciones y rutas de Storage | Los dos y las reglas de seguridad |
| [`roles.ts`](../shared/src/roles.ts) | Los 4 roles y qué puede hacer cada uno | Reglas, Functions y guardas del front |
| [`routes.ts`](../shared/src/routes.ts) | Rutas de la app y qué rol entra a cada área | Front |
| [`orders.ts`](../shared/src/orders.ts) · [`kitchen.ts`](../shared/src/kitchen.ts) · [`payments.ts`](../shared/src/payments.ts) | Esquemas de pedidos y pagos, estados y quién puede moverlos | Los dos |
| [`catalog.ts`](../shared/src/catalog.ts) · [`inventory.ts`](../shared/src/inventory.ts) | Productos, variantes, búsqueda, movimientos de stock y formato del CSV | Los dos |
| [`membership.ts`](../shared/src/membership.ts) · [`stats.ts`](../shared/src/stats.ts) · [`users.ts`](../shared/src/users.ts) | Membresía, estadísticas diarias y perfil de usuario | Los dos |
| [`common.ts`](../shared/src/common.ts) | Pesos enteros, fechas del negocio en hora de Colombia, ids | Los dos |

El modelo completo, con quién escribe cada colección, está en [ARQUITECTURA.md](ARQUITECTURA.md).

## Cómo se usa

**En el back**, cada Function valida lo que recibe con el esquema del contrato antes de hacer nada:

```ts
import { CALLABLES } from '@topdeck/shared';

const input = CALLABLES.createOrder.request.parse(request.data); // falla si el front mandó otra cosa
```

**En el front**, las llamadas quedan tipadas, y los formularios pueden validar con los mismos esquemas:

```ts
import type { CallableRequest, CallableResponse } from '@topdeck/shared';

const body: CallableRequest<'createOrder'> = { items, shippingZoneId, recipient, address };
```

**Los estados** salen del contrato, no se escriben a mano. La pantalla de cocina pinta una columna por cada valor de
`KITCHEN_STATUSES`, y los botones de cada pedido salen de `nextStatuses(KITCHEN_TRANSITIONS, estado, rol)`.

**Mientras una Function no existe**, el front usa un stub que respeta la misma firma. Cuando llega la real, solo se
cambia el stub.

## Cómo se cambia

Cambiar un nombre hoy es una línea; cuando ya existen pantallas, Functions, reglas y datos guardados en Firestore,
es una migración. Por eso:

1. Todo cambio al contrato va en un PR propio, o claramente separado, que **aprueban los dos**.
2. El PR actualiza los tests de `shared/test/` y, si cambia el modelo, [ARQUITECTURA.md](ARQUITECTURA.md).
3. Renombrar o quitar un campo que ya tiene datos guardados exige un plan de migración en el mismo PR.
4. Agregar un campo opcional o una Function nueva es barato; renombrar o cambiar un tipo es caro.

## Qué revisar al aprobarlo

Quien construye pantallas no necesita leer cada línea. Basta con responder tres preguntas:

1. Para cada pantalla que voy a hacer, ¿lo que mandan y devuelven las Functions me alcanza?
2. ¿Los estados y sus nombres me sirven para pintar cocina, caja y el seguimiento de pedidos?
3. ¿Falta algo? Si falta, se agrega antes de mergear.
