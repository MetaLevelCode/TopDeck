import { z } from 'zod';
import { cop, docId, normalizeText, timestamp } from './common';

// ---------------------------------------------------------------------------
// Atributos (Módulo A: juego, set, condición, idioma, foil)
// ---------------------------------------------------------------------------

export const GAMES = ['magic', 'pokemon', 'yugioh', 'lorcana', 'onepiece', 'otro'] as const;
export const game = z.enum(GAMES);
export type Game = z.infer<typeof game>;
export const GAME_LABEL: Readonly<Record<Game, string>> = {
  magic: 'Magic: The Gathering',
  pokemon: 'Pokémon',
  yugioh: 'Yu-Gi-Oh!',
  lorcana: 'Lorcana',
  onepiece: 'One Piece',
  otro: 'Otro',
};

/** Singles, bundles, sellado y consumibles (fundas, deckboxes, etc.). */
export const PRODUCT_KINDS = ['single', 'sellado', 'bundle', 'consumible'] as const;
export const productKind = z.enum(PRODUCT_KINDS);
export type ProductKind = z.infer<typeof productKind>;
export const PRODUCT_KIND_LABEL: Readonly<Record<ProductKind, string>> = {
  single: 'Carta suelta',
  sellado: 'Producto sellado',
  bundle: 'Bundle',
  consumible: 'Accesorio',
};

export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'] as const;
export const condition = z.enum(CONDITIONS);
export type Condition = z.infer<typeof condition>;
export const CONDITION_LABEL: Readonly<Record<Condition, string>> = {
  NM: 'Near Mint',
  LP: 'Lightly Played',
  MP: 'Moderately Played',
  HP: 'Heavily Played',
  DMG: 'Dañada',
};

export const LANGUAGES = ['es', 'en', 'pt', 'ja', 'fr', 'de', 'it', 'ko', 'zh'] as const;
export const language = z.enum(LANGUAGES);
export type Language = z.infer<typeof language>;

export const FINISHES = ['normal', 'foil', 'etched'] as const;
export const finish = z.enum(FINISHES);
export type Finish = z.infer<typeof finish>;

// ---------------------------------------------------------------------------
// Productos: `products/{productId}`
// ---------------------------------------------------------------------------

const productFields = {
  name: z.string().trim().min(1).max(200),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug en minúsculas, números y guiones'),
  game,
  description: z.string().max(5000).optional(),
  images: z.array(z.url()).max(10),
  active: z.boolean(),
  /** Prefijos normalizados del nombre para buscar con `array-contains` (ver `searchTokens`). */
  searchTokens: z.array(z.string()).max(300),
  createdAt: timestamp,
  updatedAt: timestamp,
};

export const singleProduct = z.object({
  ...productFields,
  kind: z.literal('single'),
  set: z.object({
    code: z.string().trim().min(1).max(12),
    name: z.string().trim().min(1).max(120),
  }),
  collectorNumber: z.string().max(16).optional(),
  rarity: z.enum(['common', 'uncommon', 'rare', 'mythic', 'special']).optional(),
  /** Solo si se enriqueció con Scryfall al cargarla. */
  scryfallId: z.uuid().optional(),
});

export const otherProduct = z.object({
  ...productFields,
  kind: z.enum(['sellado', 'bundle', 'consumible']),
});

export const product = z.discriminatedUnion('kind', [singleProduct, otherProduct]);
export type Product = z.infer<typeof product>;

// ---------------------------------------------------------------------------
// Variantes: `products/{productId}/variants/{variantId}`
// El stock vive por variante: un single NM en inglés foil es otra variante que uno LP en español.
// ---------------------------------------------------------------------------

export const variant = z
  .object({
    productId: docId,
    sku: z.string().regex(/^[A-Z0-9-]{3,40}$/, 'SKU en mayúsculas, números y guiones'),
    /** Obligatorios en singles; vacíos en el resto. */
    condition: condition.optional(),
    language: language.optional(),
    finish: finish.optional(),
    price: cop,
    /** Unidades físicas en la tienda. */
    stock: z.number().int().nonnegative(),
    /** Unidades apartadas por pedidos que aún no se pagan. */
    reserved: z.number().int().nonnegative(),
    lowStockThreshold: z.number().int().nonnegative(),
    active: z.boolean(),
    updatedAt: timestamp,
  })
  .refine((v) => v.reserved <= v.stock, {
    message: 'No se puede reservar más de lo que hay en stock',
    path: ['reserved'],
  });
export type Variant = z.infer<typeof variant>;

/** Lo que se puede vender ya: stock menos lo reservado. */
export function availableUnits(v: Pick<Variant, 'stock' | 'reserved'>): number {
  return v.stock - v.reserved;
}

export function isLowStock(v: Pick<Variant, 'stock' | 'reserved' | 'lowStockThreshold'>): boolean {
  return availableUnits(v) <= v.lowStockThreshold;
}

/** Comprueba que una variante tenga los atributos que exige el tipo de producto. */
export function variantFitsKind(kind: ProductKind, v: Pick<Variant, 'condition' | 'language' | 'finish'>): boolean {
  const hasSingleAttrs = v.condition !== undefined && v.language !== undefined && v.finish !== undefined;
  const hasNone = v.condition === undefined && v.language === undefined && v.finish === undefined;
  return kind === 'single' ? hasSingleAttrs : hasNone;
}

/** Texto corto para carrito, pedidos y admin: "NM · EN · Foil". */
export function variantLabel(v: Pick<Variant, 'condition' | 'language' | 'finish'>): string {
  const parts = [v.condition, v.language?.toUpperCase(), v.finish === 'normal' ? undefined : v.finish];
  return parts
    .filter((p): p is string => Boolean(p))
    .map((p) => (p === 'foil' ? 'Foil' : p === 'etched' ? 'Etched' : p))
    .join(' · ');
}

// ---------------------------------------------------------------------------
// Búsqueda por prefijo (Firestore no tiene búsqueda de texto)
// ---------------------------------------------------------------------------

const MIN_PREFIX = 2;
const MAX_PREFIX = 15;

/** Todos los prefijos de cada palabra del nombre (y del set), normalizados. Lo escribe el back. */
export function searchTokens(...texts: string[]): string[] {
  const tokens = new Set<string>();
  for (const word of texts.flatMap((t) => normalizeText(t).split(' '))) {
    for (let len = MIN_PREFIX; len <= Math.min(word.length, MAX_PREFIX); len++) {
      tokens.add(word.slice(0, len));
    }
  }
  return [...tokens];
}

/**
 * La palabra con la que el front consulta (`array-contains`): la más larga de la búsqueda,
 * recortada al prefijo máximo. Las demás palabras se filtran en el cliente.
 */
export function searchKey(query: string): string | null {
  const words = normalizeText(query)
    .split(' ')
    .filter((w) => w.length >= MIN_PREFIX);
  if (words.length === 0) return null;
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
  return longest.slice(0, MAX_PREFIX);
}
