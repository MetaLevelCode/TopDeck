/**
 * Carga datos de ejemplo en los emuladores de Firebase: usuarios con sus roles, catálogo con
 * variantes, zonas de envío, menú del café, mesas y un plan de membresía.
 *
 *   npm run emulators   # en una terminal
 *   npm run seed        # en otra
 *
 * Solo escribe en los emuladores: si no los encuentra, apunta al puerto local de `firebase.json`,
 * así que nunca toca un proyecto real. Cada documento se valida con el esquema del contrato de datos
 * antes de escribirse, y los ids son fijos: correrlo dos veces deja lo mismo.
 */
import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp, getFirestore, type DocumentReference } from 'firebase-admin/firestore';
import {
  COLLECTIONS,
  menuCategory,
  menuItem,
  membershipPlan,
  normalizeText,
  product,
  searchTokens,
  shippingZone,
  table,
  userProfile,
  variant,
  variantFitsKind,
  type Product,
  type Role,
  type Variant,
} from '@topdeck/shared';
import type { z } from 'zod';

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';

const PROJECT_ID = process.env.GCLOUD_PROJECT ?? 'demo-topdeck';
if (!PROJECT_ID.startsWith('demo-')) {
  throw new Error(`El seed solo corre contra un proyecto demo de los emuladores, no contra "${PROJECT_ID}".`);
}

initializeApp({ projectId: PROJECT_ID });
const db = getFirestore();
const auth = getAuth();
const now = Timestamp.now();
const batch = db.batch();
let written = 0;

/** Valida contra el contrato de datos y encola la escritura. Un dato inválido detiene el seed. */
function put<S extends z.ZodType>(ref: DocumentReference, schema: S, data: z.input<S>) {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(`${ref.path} no cumple el contrato de datos:\n${JSON.stringify(result.error.issues, null, 2)}`);
  }
  batch.set(ref, data as Record<string, unknown>);
  written++;
}

const slug = (text: string) => normalizeText(text).replace(/ /g, '-');

// ---------------------------------------------------------------------------
// Usuarios: uno por rol. Contraseña de desarrollo, válida solo en el emulador.
// ---------------------------------------------------------------------------

const DEV_PASSWORD = 'topdeck-dev';
const USERS: { role: Role; name: string }[] = [
  { role: 'admin', name: 'Admin Top Deck' },
  { role: 'cajero', name: 'Caja Top Deck' },
  { role: 'cocina', name: 'Cocina Top Deck' },
  { role: 'cliente', name: 'Cliente de prueba' },
];

for (const { role, name } of USERS) {
  const uid = `seed-${role}`;
  const email = `${role}@topdeck.test`;
  await auth.deleteUser(uid).catch(() => undefined);
  await auth.createUser({ uid, email, password: DEV_PASSWORD, displayName: name, emailVerified: true });
  // El cliente no lleva claim: sin claim, `roleFromClaims` devuelve 'cliente'.
  if (role !== 'cliente') await auth.setCustomUserClaims(uid, { role });
  put(db.collection(COLLECTIONS.users).doc(uid), userProfile, { displayName: name, email, role, createdAt: now });
}

// ---------------------------------------------------------------------------
// Zonas de envío (valores de ejemplo: las tarifas reales las define el cliente)
// ---------------------------------------------------------------------------

const ZONES = [
  { id: 'recoger', name: 'Recoger en tienda', cost: 0 },
  { id: 'pereira', name: 'Pereira y Dosquebradas', cost: 8_000 },
  { id: 'eje-cafetero', name: 'Eje Cafetero', cost: 15_000 },
  { id: 'nacional', name: 'Resto del país', cost: 22_000 },
];
ZONES.forEach(({ id, ...zone }, order) =>
  put(db.collection(COLLECTIONS.shippingZones).doc(id), shippingZone, { ...zone, active: true, order }),
);

// ---------------------------------------------------------------------------
// Catálogo: productos y sus variantes
// ---------------------------------------------------------------------------

type SeedVariant = Pick<Variant, 'sku' | 'price' | 'stock'> & Partial<Pick<Variant, 'condition' | 'language' | 'finish'>>;
type SeedProduct = { id: string; variants: SeedVariant[] } & (
  | { kind: 'single'; name: string; game: Product['game']; set: { code: string; name: string }; collectorNumber: string; rarity: 'common' | 'uncommon' | 'rare' | 'mythic' }
  | { kind: 'sellado' | 'bundle' | 'consumible'; name: string; game: Product['game'] }
);

const PRODUCTS: SeedProduct[] = [
  {
    id: 'sol-ring-cmm',
    kind: 'single',
    name: 'Sol Ring',
    game: 'magic',
    set: { code: 'CMM', name: 'Commander Masters' },
    collectorNumber: '410',
    rarity: 'uncommon',
    variants: [
      { sku: 'MTG-CMM-410-NM-EN', condition: 'NM', language: 'en', finish: 'normal', price: 9_000, stock: 6 },
      { sku: 'MTG-CMM-410-NM-EN-F', condition: 'NM', language: 'en', finish: 'foil', price: 28_000, stock: 1 },
      { sku: 'MTG-CMM-410-LP-ES', condition: 'LP', language: 'es', finish: 'normal', price: 7_000, stock: 2 },
    ],
  },
  {
    id: 'lightning-bolt-2x2',
    kind: 'single',
    name: 'Lightning Bolt',
    game: 'magic',
    set: { code: '2X2', name: 'Double Masters 2022' },
    collectorNumber: '117',
    rarity: 'uncommon',
    variants: [
      { sku: 'MTG-2X2-117-NM-EN', condition: 'NM', language: 'en', finish: 'normal', price: 6_000, stock: 0 },
      { sku: 'MTG-2X2-117-MP-EN-F', condition: 'MP', language: 'en', finish: 'foil', price: 18_000, stock: 1 },
    ],
  },
  {
    id: 'caja-sobres-pokemon',
    kind: 'sellado',
    name: 'Caja de sobres Pokémon (36 sobres)',
    game: 'pokemon',
    variants: [{ sku: 'PKM-CAJA-36', price: 620_000, stock: 3 }],
  },
  {
    id: 'mazo-inicio-yugioh',
    kind: 'bundle',
    name: 'Mazo de inicio Yu-Gi-Oh! con fundas',
    game: 'yugioh',
    variants: [{ sku: 'YGO-INICIO-BUNDLE', price: 85_000, stock: 5 }],
  },
  {
    id: 'fundas-mate-negras',
    kind: 'consumible',
    name: 'Fundas mate negras x100',
    game: 'otro',
    variants: [{ sku: 'ACC-FUNDAS-NEGRAS-100', price: 35_000, stock: 20 }],
  },
];

for (const { id, variants, ...fields } of PRODUCTS) {
  const productRef = db.collection(COLLECTIONS.products).doc(id);
  const setName = fields.kind === 'single' ? fields.set.name : '';
  put(productRef, product, {
    ...fields,
    slug: slug(fields.name),
    images: [],
    active: true,
    searchTokens: searchTokens(fields.name, setName),
    createdAt: now,
    updatedAt: now,
  });
  for (const v of variants) {
    if (!variantFitsKind(fields.kind, v)) throw new Error(`${v.sku}: atributos que no corresponden a "${fields.kind}"`);
    put(productRef.collection(COLLECTIONS.variants).doc(v.sku.toLowerCase()), variant, {
      ...v,
      productId: id,
      reserved: 0,
      lowStockThreshold: 1,
      active: true,
      updatedAt: now,
    });
  }
}

// ---------------------------------------------------------------------------
// Café: categorías, platos y mesas. Sin fotos hasta la sesión del Módulo D.
// ---------------------------------------------------------------------------

const CATEGORIES = [
  { id: 'bebidas-calientes', name: 'Bebidas calientes' },
  { id: 'bebidas-frias', name: 'Bebidas frías' },
  { id: 'para-picar', name: 'Para picar' },
];
CATEGORIES.forEach(({ id, name }, order) =>
  put(db.collection(COLLECTIONS.menuCategories).doc(id), menuCategory, { name, order, active: true }),
);

const MENU = [
  { id: 'cafe-americano', categoryId: 'bebidas-calientes', name: 'Café americano', price: 5_000 },
  { id: 'capuchino', categoryId: 'bebidas-calientes', name: 'Capuchino', price: 7_500 },
  { id: 'chocolate', categoryId: 'bebidas-calientes', name: 'Chocolate con queso', price: 8_000 },
  { id: 'limonada-coco', categoryId: 'bebidas-frias', name: 'Limonada de coco', price: 9_000 },
  { id: 'malteada', categoryId: 'bebidas-frias', name: 'Malteada de la casa', price: 12_000, available: false },
  { id: 'nachos', categoryId: 'para-picar', name: 'Nachos para la mesa', price: 18_000 },
  { id: 'empanadas', categoryId: 'para-picar', name: 'Empanadas x3', price: 9_000 },
];
MENU.forEach(({ id, available = true, ...item }, order) =>
  put(db.collection(COLLECTIONS.menuItems).doc(id), menuItem, { ...item, media: [], available, active: true, order }),
);

for (let number = 1; number <= 6; number++) {
  put(db.collection(COLLECTIONS.tables).doc(`mesa-${number}`), table, {
    number,
    label: `Mesa ${number}`,
    qrToken: randomBytes(16).toString('hex'),
    active: true,
  });
}

// ---------------------------------------------------------------------------
// Membresía (plan de ejemplo: el cliente define beneficios, precio y vigencia)
// ---------------------------------------------------------------------------

put(db.collection(COLLECTIONS.membershipPlans).doc('mensual'), membershipPlan, {
  name: 'Membresía mensual',
  benefits: ['Beneficio de ejemplo 1', 'Beneficio de ejemplo 2'],
  price: 50_000,
  durationDays: 30,
  active: true,
  order: 0,
});

await batch.commit();
console.log(`Seed listo en ${PROJECT_ID}: ${written} documentos y ${USERS.length} usuarios.`);
console.log(`Usuarios: ${USERS.map((u) => `${u.role}@topdeck.test`).join(', ')} (contraseña en functions/scripts/seed.ts)`);
