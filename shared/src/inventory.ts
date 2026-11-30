import { z } from 'zod';
import { docId, timestamp } from './common';
import { condition, finish, game, language, productKind } from './catalog';

// ---------------------------------------------------------------------------
// Libro de movimientos: `inventoryMovements/{movementId}`
// Nunca se edita el stock "a mano": cada cambio es un movimiento, y el contador
// de la variante se actualiza en la misma transacción. Así el stock es auditable.
// ---------------------------------------------------------------------------

export const MOVEMENT_TYPES = ['entrada', 'ajuste', 'reserva', 'liberacion', 'venta'] as const;
export const movementType = z.enum(MOVEMENT_TYPES);
export type MovementType = z.infer<typeof movementType>;

export const inventoryMovement = z
  .object({
    productId: docId,
    variantId: docId,
    type: movementType,
    /** Positiva en todos los tipos, salvo `ajuste`, que puede restar. */
    quantity: z.number().int().refine((n) => n !== 0, 'La cantidad no puede ser 0'),
    stockAfter: z.number().int().nonnegative(),
    reservedAfter: z.number().int().nonnegative(),
    reason: z.string().max(300).optional(),
    orderId: docId.optional(),
    /** `null` cuando lo hizo el sistema (un webhook, un job). */
    actorUid: z.string().nullable(),
    createdAt: timestamp,
  })
  .refine((m) => m.type === 'ajuste' || m.quantity > 0, {
    message: 'Solo un ajuste puede tener cantidad negativa',
    path: ['quantity'],
  });
export type InventoryMovement = z.infer<typeof inventoryMovement>;

export interface StockState {
  stock: number;
  reserved: number;
}

export class InventoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InventoryError';
  }
}

/**
 * Aplica un movimiento a una variante y devuelve el estado nuevo, o lanza `InventoryError`
 * si dejaría el stock en un estado imposible. Es la única forma de mover stock en las Functions.
 *
 * - entrada: llega mercancía (stock +q)
 * - ajuste: conteo o corrección (stock ±q)
 * - reserva: un pedido sin pagar aparta unidades (reservado +q)
 * - liberacion: el pedido se cancela o vence (reservado −q)
 * - venta: el pedido se paga (stock −q y reservado −q)
 */
export function applyMovement(state: StockState, type: MovementType, quantity: number): StockState {
  if (!Number.isInteger(quantity) || quantity === 0) {
    throw new InventoryError('La cantidad debe ser un entero distinto de 0');
  }
  if (type !== 'ajuste' && quantity < 0) {
    throw new InventoryError('Solo un ajuste puede restar');
  }
  const available = state.stock - state.reserved;
  switch (type) {
    case 'entrada':
      return { stock: state.stock + quantity, reserved: state.reserved };
    case 'ajuste':
      if (quantity < 0 && -quantity > available) {
        throw new InventoryError(`El ajuste deja menos unidades que las reservadas (disponibles: ${available})`);
      }
      return { stock: state.stock + quantity, reserved: state.reserved };
    case 'reserva':
      if (quantity > available) {
        throw new InventoryError(`No hay suficientes unidades (disponibles: ${available})`);
      }
      return { stock: state.stock, reserved: state.reserved + quantity };
    case 'liberacion':
      if (quantity > state.reserved) {
        throw new InventoryError('Se intenta liberar más de lo reservado');
      }
      return { stock: state.stock, reserved: state.reserved - quantity };
    case 'venta':
      if (quantity > state.reserved) {
        throw new InventoryError('Una venta debe salir de una reserva');
      }
      return { stock: state.stock - quantity, reserved: state.reserved - quantity };
  }
}

// ---------------------------------------------------------------------------
// Carga masiva por CSV (G4 la procesa, B6 la previsualiza con el mismo esquema)
// ---------------------------------------------------------------------------

/** Columnas del CSV, en orden. La primera fila del archivo debe ser exactamente esta. */
export const INVENTORY_CSV_COLUMNS = [
  'sku',
  'juego',
  'tipo',
  'nombre',
  'set_codigo',
  'set_nombre',
  'numero',
  'condicion',
  'idioma',
  'acabado',
  'precio',
  'cantidad',
] as const;

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const optionalCell = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());

/** Una fila del CSV tal como llega (todo texto), validada y convertida. */
export const inventoryCsvRow = z
  .object({
    sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,40}$/, 'SKU inválido'),
    juego: game,
    tipo: productKind,
    nombre: z.string().trim().min(1).max(200),
    set_codigo: optionalCell(z.string().trim().max(12)),
    set_nombre: optionalCell(z.string().trim().max(120)),
    numero: optionalCell(z.string().trim().max(16)),
    condicion: optionalCell(condition),
    idioma: optionalCell(language),
    acabado: optionalCell(finish),
    precio: z.coerce.number().int('Precio en pesos, sin decimales').nonnegative(),
    /** Unidades que entran con esta carga (un movimiento `entrada`). */
    cantidad: z.coerce.number().int().nonnegative(),
  })
  .refine(
    (r) =>
      r.tipo !== 'single' ||
      (r.set_codigo && r.set_nombre && r.condicion && r.idioma && r.acabado),
    { message: 'Un single necesita set_codigo, set_nombre, condicion, idioma y acabado' },
  );
export type InventoryCsvRow = z.infer<typeof inventoryCsvRow>;

export const inventoryCsvError = z.object({
  /** Fila del archivo, contando el encabezado como fila 1. */
  row: z.number().int().positive(),
  message: z.string(),
});
export type InventoryCsvError = z.infer<typeof inventoryCsvError>;
