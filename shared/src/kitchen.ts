import { z } from 'zod';
import { businessDate, cop, docId, quantity, timestamp } from './common';
import { statusChange } from './orders';
import type { Transitions } from './stateMachine';

// ---------------------------------------------------------------------------
// Módulo BC: Cocina. Menú por QR, pantalla de cocina, caja y cierre diario.
// Fuera de alcance (cláusula 2.3 e): insumos, domicilios, reservas de mesa y propinas.
// ---------------------------------------------------------------------------

/** `menuCategories/{categoryId}` */
export const menuCategory = z.object({
  name: z.string().trim().min(1).max(60),
  order: z.number().int(),
  active: z.boolean(),
});
export type MenuCategory = z.infer<typeof menuCategory>;

export const media = z.object({
  type: z.enum(['imagen', 'video']),
  url: z.url(),
  /** Cuadro que se muestra mientras carga un video. */
  posterUrl: z.url().optional(),
});
export type Media = z.infer<typeof media>;

/** `menuItems/{itemId}` */
export const menuItem = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).optional(),
  categoryId: docId,
  price: cop,
  /** Vacío hasta la sesión de fotos (Módulo D): el front muestra un placeholder. */
  media: z.array(media).max(6),
  /** `false` = agotado. Lo puede cambiar cocina o admin. */
  available: z.boolean(),
  active: z.boolean(),
  order: z.number().int(),
});
export type MenuItem = z.infer<typeof menuItem>;

/**
 * `tables/{tableId}`. El QR de la mesa lleva `/mesa/{tableId}?t={qrToken}`; el token evita que
 * alguien pida a nombre de otra mesa cambiando el número en la URL.
 */
export const table = z.object({
  number: z.number().int().positive(),
  label: z.string().trim().min(1).max(40),
  qrToken: z.string().min(16).max(64),
  active: z.boolean(),
});
export type Table = z.infer<typeof table>;

export const KITCHEN_STATUSES = [
  'pendiente_pago',
  'en_espera',
  'en_preparacion',
  'listo',
  'entregado',
  'cancelado',
] as const;
export const kitchenStatus = z.enum(KITCHEN_STATUSES);
export type KitchenStatus = z.infer<typeof kitchenStatus>;

export const KITCHEN_STATUS_LABEL: Readonly<Record<KitchenStatus, string>> = {
  pendiente_pago: 'Esperando pago',
  en_espera: 'En espera',
  en_preparacion: 'En preparación',
  listo: 'Listo',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

/**
 * - Pago en efectivo: el pedido entra directo `en_espera` y se cobra en caja.
 * - Pago por pasarela: entra en `pendiente_pago` y pasa a cocina cuando el webhook lo aprueba.
 */
export const KITCHEN_TRANSITIONS: Transitions<KitchenStatus> = {
  pendiente_pago: { en_espera: ['sistema'], cancelado: ['sistema', 'cajero', 'admin'] },
  en_espera: { en_preparacion: ['cocina', 'admin'], cancelado: ['cajero', 'admin'] },
  en_preparacion: { listo: ['cocina', 'admin'] },
  listo: { entregado: ['cocina', 'cajero', 'admin'] },
  entregado: {},
  cancelado: {},
};

export const KITCHEN_PAYMENT_METHODS = ['pasarela', 'efectivo'] as const;
export const kitchenPaymentMethod = z.enum(KITCHEN_PAYMENT_METHODS);
export type KitchenPaymentMethod = z.infer<typeof kitchenPaymentMethod>;

export const kitchenOrderItem = z
  .object({
    menuItemId: docId,
    name: z.string().min(1),
    unitPrice: cop,
    quantity,
    notes: z.string().trim().max(200).optional(),
    subtotal: cop,
  })
  .refine((i) => i.subtotal === i.unitPrice * i.quantity, {
    message: 'El subtotal no coincide con precio × cantidad',
    path: ['subtotal'],
  });
export type KitchenOrderItem = z.infer<typeof kitchenOrderItem>;

/** `kitchenOrders/{kitchenOrderId}` */
export const kitchenOrder = z
  .object({
    /** Consecutivo del día (se reinicia cada día): es el número que se canta en la barra. */
    number: z.number().int().positive(),
    businessDate,
    tableId: docId,
    tableNumber: z.number().int().positive(),
    /** uid anónimo del celular que pidió: con él la mesa ve el estado de su pedido. */
    clientUid: z.string(),
    items: z.array(kitchenOrderItem).min(1).max(40),
    notes: z.string().trim().max(500).optional(),
    total: cop,
    paymentMethod: kitchenPaymentMethod,
    paymentStatus: z.enum(['pendiente', 'pagado']),
    paymentId: docId.nullable(),
    /** uid del cajero que recibió el efectivo. */
    cashReceivedBy: z.string().nullable(),
    status: kitchenStatus,
    statusHistory: z.array(statusChange(kitchenStatus)).min(1),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .refine((o) => o.total === o.items.reduce((sum, i) => sum + i.subtotal, 0), {
    message: 'El total no coincide con los ítems',
    path: ['total'],
  });
export type KitchenOrder = z.infer<typeof kitchenOrder>;

/** Estado inicial según cómo se paga. */
export function initialKitchenStatus(method: KitchenPaymentMethod): KitchenStatus {
  return method === 'pasarela' ? 'pendiente_pago' : 'en_espera';
}

/** `cashClosings/{businessDate}`: un cierre por día; una vez creado, ese día queda cerrado. */
export const cashClosing = z
  .object({
    businessDate,
    closedBy: z.string(),
    closedAt: timestamp,
    totals: z.object({ efectivo: cop, pasarela: cop, total: cop }),
    ordersCount: z.number().int().nonnegative(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((c) => c.totals.total === c.totals.efectivo + c.totals.pasarela, {
    message: 'El total del cierre no cuadra',
    path: ['totals', 'total'],
  });
export type CashClosing = z.infer<typeof cashClosing>;

/** Suma del día para el cierre: solo pedidos pagados y no cancelados. */
export function cashTotals(
  orders: ReadonlyArray<Pick<KitchenOrder, 'total' | 'paymentMethod' | 'paymentStatus' | 'status'>>,
): { efectivo: number; pasarela: number; total: number; ordersCount: number } {
  let efectivo = 0;
  let pasarela = 0;
  let ordersCount = 0;
  for (const o of orders) {
    if (o.paymentStatus !== 'pagado' || o.status === 'cancelado') continue;
    if (o.paymentMethod === 'efectivo') efectivo += o.total;
    else pasarela += o.total;
    ordersCount++;
  }
  return { efectivo, pasarela, total: efectivo + pasarela, ordersCount };
}
