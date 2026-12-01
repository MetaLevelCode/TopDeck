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

## Reglas de Firestore y Storage

Hasta G2 todo está cerrado, salvo leer lo activo del catálogo, las variantes, las zonas de envío, los planes de
membresía y el menú. Por eso una consulta de esas colecciones debe filtrar `where('active', '==', true)`; sin ese
filtro, Firestore la rechaza. G2 abre lo demás según el rol.

## Antes de abrir un PR

```bash
npm run check
```

Corre typecheck, lint, tests y build de los tres workspaces, lo mismo que el CI de GitHub Actions
([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)). El CI además corre el seed contra los emuladores.

## Scripts de instalación

npm 11 bloquea los scripts de instalación de las dependencias, y `allowScripts` en `package.json` los deja
negados todos: nada se ejecuta al instalar. Si una dependencia nueva deja de funcionar sin su script, se aprueba
con `npm install-scripts approve <paquete>`, y queda en el PR para que el otro socio lo revise.
