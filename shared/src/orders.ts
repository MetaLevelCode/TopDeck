import { z } from 'zod';
import { cop, docId, phoneCo, quantity, timestamp } from './common';
import type { Transitions } from './stateMachine';

// ---------------------------------------------------------------------------
// Pedidos de la tienda virtual: `orders/{orderId}` (Módulo A)
// ---------------------------------------------------------------------------

export const ORDER_STATUSES = [
  'pendiente_pago',
  'pagado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
  'expirado',
] as const;
export const orderStatus = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof orderStatus>;

export const ORDER_STATUS_LABEL: Readonly<Record<OrderStatus, string>> = {
  pendiente_pago: 'Pendiente de pago',
  pagado: 'Pagado',
  preparando: 'Preparando',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
  expirado: 'Vencido',
};

/**
 * - El pago lo confirma solo el webhook (`sistema`), nunca el navegador.
 * - Un pedido sin pagar vence a los `RESERVATION_MINUTES` y libera su stock.
 * - Cancelar un pedido pagado no reembolsa solo: el reembolso se hace en la pasarela.
 */
export const ORDER_TRANSITIONS: Transitions<OrderStatus> = {
  pendiente_pago: { pagado: ['sistema'], cancelado: ['cliente', 'admin'], expirado: ['sistema'] },
  pagado: { preparando: ['admin'], cancelado: ['admin'] },
  preparando: { enviado: ['admin'], cancelado: ['admin'] },
  enviado: { entregado: ['admin'] },
  entregado: {},
  cancelado: {},
  expirado: {},
};

/** Minutos que un pedido sin pagar mantiene apartado su stock. */
export const RESERVATION_MINUTES = 30;

/** Copia del producto al momento de comprar: si el precio cambia después, el pedido no cambia. */
export const orderItem = z
  .object({
    productId: docId,
    variantId: docId,
    name: z.string().min(1),
    variantLabel: z.string(),
    image: z.url().optional(),
    unitPrice: cop,
    quantity,
    subtotal: cop,
  })
  .refine((i) => i.subtotal === i.unitPrice * i.quantity, {
    message: 'El subtotal no coincide con precio × cantidad',
    path: ['subtotal'],
  });
export type OrderItem = z.infer<typeof orderItem>;

/** `shippingZones/{zoneId}`: las tarifas que define el cliente. "Recoger en tienda" es una zona con costo 0. */
export const shippingZone = z.object({
  name: z.string().trim().min(1).max(80),
  cost: cop,
  active: z.boolean(),
  order: z.number().int(),
});
export type ShippingZone = z.infer<typeof shippingZone>;

export const recipient = z.object({
  name: z.string().trim().min(3).max(120),
  phone: phoneCo,
});

export const address = z.object({
  department: z.string().trim().min(2).max(60),
  city: z.string().trim().min(2).max(60),
  line1: z.string().trim().min(5).max(160),
  line2: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const statusChange = <S extends z.ZodType>(status: S) =>
  z.object({
    status,
    at: timestamp,
    /** uid de quien lo cambió; `null` si fue el sistema. */
    by: z.string().nullable(),
  });

export const order = z
  .object({
    /** Número legible y consecutivo, sale de `counters/orders`. Se muestra como `TD-0001`. */
    number: z.number().int().positive(),
    customerUid: z.string(),
    customerEmail: z.email(),
    items: z.array(orderItem).min(1).max(50),
    subtotal: cop,
    shippingCost: cop,
    total: cop,
    shipping: z.object({
      zoneId: docId,
      zoneName: z.string(),
      recipient,
      address,
    }),
    status: orderStatus,
    paymentId: docId.nullable(),
    /** Hasta cuándo se aparta el stock; `null` cuando ya se pagó o se cerró. */
    reservedUntil: timestamp.nullable(),
    statusHistory: z.array(statusChange(orderStatus)).min(1),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .refine((o) => o.subtotal === o.items.reduce((sum, i) => sum + i.subtotal, 0), {
    message: 'El subtotal no coincide con los ítems',
    path: ['subtotal'],
  })
  .refine((o) => o.total === o.subtotal + o.shippingCost, {
    message: 'El total no coincide con subtotal + envío',
    path: ['total'],
  });
export type Order = z.infer<typeof order>;

/** Totales de un pedido. Las Functions lo usan con los precios de la base de datos, nunca con los del navegador. */
export function computeTotals(
  items: ReadonlyArray<{ unitPrice: number; quantity: number }>,
  shippingCost = 0,
): { subtotal: number; total: number } {
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  return { subtotal, total: subtotal + shippingCost };
}

export function formatOrderNumber(n: number, prefix = 'TD'): string {
  return `${prefix}-${String(n).padStart(4, '0')}`;
}
