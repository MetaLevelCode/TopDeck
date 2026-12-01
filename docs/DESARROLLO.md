# Desarrollo local

Todo corre en el computador con los emuladores de Firebase: no hace falta un proyecto real ni internet para
trabajar. El proyecto local se llama `demo-topdeck`; el prefijo `demo-` hace que Firebase nunca toque la nube.

## Requisitos

- **Node 24** desde 24.22.3 (lo fija `.nvmrc`). Con otra versión, `npm install` falla con `EBADENGINE`.
- **Java 21 o superior**, que piden los emuladores de Firestore y Storage.

`firebase-tools` viene como dependencia del repo: se usa con `npx firebase`, sin instalarlo global.

## Arrancar

```bash
npm install
```

```bash
npm run emulators
```

Con los emuladores arriba, en otra terminal:

```bash
npm run seed
```

```bash
npm run dev
```

| Qué | Dónde |
| --- | --- |
| App web (Vite) | http://localhost:5173 |
| Consola de los emuladores | http://localhost:4000 |
| Auth · Firestore · Functions · Storage | puertos 9099 · 8080 · 5001 · 9199 |
| Hosting con el build de `web/dist` | http://localhost:5002 |

Los emuladores arrancan vacíos cada vez: `npm run seed` vuelve a cargar los datos de ejemplo.

## Datos de ejemplo

[`functions/scripts/seed.ts`](../functions/scripts/seed.ts) crea un usuario por rol (`admin@topdeck.test`,
`cajero@`, `cocina@`, `cliente@`; la contraseña está en el script), productos con variantes, zonas de envío, el menú
del café sin fotos, 6 mesas y un plan de membresía. Cada documento se valida con el esquema del contrato antes de
escribirse: si el contrato cambia y el seed no, el seed falla, y también el CI.

## Roles y reglas

El rol de cada usuario es el custom claim `role` de su token; sin claim, es `cliente`. Qué puede hacer cada rol
está en `CAPABILITIES_BY_ROLE` ([`shared/src/roles.ts`](../shared/src/roles.ts)), y de ahí salen las reglas:

- **Firestore** ([`firestore.rules`](../firestore.rules)) y **Storage** ([`storage.rules`](../storage.rules))
  copian esa matriz en su bloque `capabilities()`. Si cambias `roles.ts`, corre `npm run rules:sync`; un test
  falla mientras no coincidan.
- Lo que no se permite está negado. Dinero, stock, pedidos y pagos los escriben solo las Functions.
- Sin sesión se lee lo activo del catálogo, las zonas de envío, los planes y el menú. Esas consultas deben filtrar
  `where('active', '==', true)`, y las de pedidos, por el uid del dueño (`customerUid`, `clientUid`…); sin el
  filtro, Firestore las rechaza.

**Asignar roles.** El admin llama a `setUserRole`. El usuario ve su rol nuevo al refrescar el token
(`getIdToken(true)`) o al volver a iniciar sesión; si pierde un rol de personal, se le cierran las sesiones.

**El primer admin.** Nadie puede llamar a `setUserRole` hasta que exista uno. Con el usuario ya registrado:

```bash
npm run make-admin -- <correo> --project <id-del-proyecto>
```

Contra un proyecto real usa las credenciales de `gcloud auth application-default login`. En los emuladores,
`--project demo-topdeck`.

## Antes de abrir un PR

```bash
npm run check
```

Corre typecheck, lint, tests y build de los tres workspaces, y después `npm run test:emulators`: levanta los
emuladores, corre el seed y los tests de reglas y de Functions. Es lo mismo que el CI de GitHub Actions
([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).

## Scripts de instalación

npm 11 bloquea los scripts de instalación de las dependencias, y `allowScripts` en `package.json` los deja
negados todos: nada se ejecuta al instalar. Si una dependencia nueva deja de funcionar sin su script, se aprueba
con `npm install-scripts approve <paquete>`, y queda en el PR para que el otro socio lo revise.
