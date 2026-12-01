# Top Deck

Tienda virtual, inventario y cocina para Top Deck (Pereira), construida por Meta Level sobre Firebase.
Repositorio: https://github.com/MetaLevelCode/TopDeck. Guerra lleva el back y la infraestructura; Baquero, el front.

## Contrato de datos

`shared/` (`@topdeck/shared`) es el **contrato de datos** entre front y back: esquemas zod, colecciones, roles,
estados con sus transiciones, rutas y la entrada y salida de cada Cloud Function. Todo código que lea, escriba o
transporte datos parte del contrato de datos:

- Importa de `@topdeck/shared` los nombres de colección, campos, estados, roles, rutas y tipos, y úsalos tal cual.
- Declara cada Function que llama el front con `contractCall('<nombre>', ...)` de `functions/src/lib/contract.ts`,
  que valida la entrada con `CALLABLES.<nombre>.request` antes de llamar al handler.
- Cuando algo no está en el contrato de datos, primero cambia `shared/` y sus tests (`shared/test/`) en un commit
  propio, y señálalo en el PR: lo aprueban Guerra y Baquero. Renombrar o cambiar el tipo de un campo que ya tiene
  datos guardados exige un plan de migración en el mismo PR.
- Un cambio al contrato de datos está listo cuando `npm run shared:check` pasa.

Al cambiar o revisar el contrato de datos, lee [docs/CONTRATO_DE_DATOS.md](docs/CONTRATO_DE_DATOS.md).

## Reglas de negocio

- Precios, totales, stock, estados de pedidos y roles se calculan y escriben solo en Cloud Functions; el front
  muestra y llama.
- El stock cambia solo con `applyMovement()`, dentro de una transacción que también registra el movimiento en
  `inventoryMovements`.
- Las transiciones de estado se validan con `canTransition()`; los botones del front salen de `nextStatuses()`.
- Un pedido o pago queda pagado solo por el webhook de la pasarela, con la firma verificada y cada evento
  procesado una vez.
- El dinero va en pesos colombianos enteros (`cop`); el día de caja y de estadísticas sale de `toBusinessDate()`,
  en hora de Colombia.

Antes de diseñar una funcionalidad o una colección nueva, lee [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y las
decisiones de [docs/adr/](docs/adr/).

## Alcance

El contrato con el cliente cubre los módulos B0 (base), A (tienda e inventario), BC (cocina) y D (multimedia).
Torneos, fidelización, facturación DIAN, guías de transportadora, cobro recurrente, apps nativas, venta en el punto
físico, domicilios, reservas, propinas e insumos se cotizan aparte: si una tarea los pide, avisa antes de
construirlos.

## Convenciones

- Un cambio está listo cuando `npm run check` pasa. Para correr la app, los emuladores o el seed, lee
  [docs/DESARROLLO.md](docs/DESARROLLO.md).
- La versión de Node la fija `.nvmrc` (Node 24 desde 24.22.3, por un parche de seguridad). Ante `EBADENGINE`,
  cambia de versión de Node; `engines` y `engine-strict` se quedan como están.
- Interfaz, documentación y commits en español; commits con Conventional Commits (`feat:`, `fix:`, `chore:`).
- Una sesión del plan es una rama `feat/<id>-<tema>` (por ejemplo `feat/g3-inventario`) y un PR, que revisa el
  otro socio. El cuerpo del PR sigue [.claude/skills/pr/SKILL.md](.claude/skills/pr/SKILL.md).
