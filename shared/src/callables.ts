import { z } from 'zod';
import { businessDate, cop, docId, quantity } from './common';
import { inventoryCsvError } from './inventory';
import { kitchenPaymentMethod, kitchenStatus } from './kitchen';
import { address, orderStatus, recipient } from './orders';
import { checkoutSession } from './payments';
import { role } from './roles';

/**
 * Las Functions que el front llama (`httpsCallable`). Cada una valida su `request` con este
 * esquema en el servidor, y el front tipa la llamada con él. Es el contrato entre Guerra y Baquero:
 * mientras una Function no exista, el front usa un stub que respeta la misma firma.
 */
interface CallableContract {
  request: z.ZodType;
  response: z.ZodType;
}

const ok = z.object({ ok: z.literal(true) });

export const CALLABLES = {
  /** Admin asigna un rol. Actualiza el custom claim y el espejo en `users/{uid}`. */
  setUserRole: {
    request: z.object({ uid: z.string().min(1), role }),
    response: ok,
  },

  /** Crea el pedido con precios del servidor, aparta el stock y abre el cobro. */
  createOrder: {
    request: z.object({
      items: z
        .array(z.object({ productId: docId, variantId: docId, quantity }))
        .min(1)
        .max(50),
      shippingZoneId: docId,
      recipient,
      address,
    }),
    response: z.object({
      orderId: docId,
      orderNumber: z.number().int().positive(),
      total: cop,
      checkout: checkoutSession,
    }),
  },

  /** El cliente cancela su pedido sin pagar; el admin cancela cualquiera que la máquina de estados permita. */
  cancelOrder: {
    request: z.object({ orderId: docId }),
    response: ok,
  },

  updateOrderStatus: {
    request: z.object({ orderId: docId, to: orderStatus }),
    response: ok,
  },

  adjustInventory: {
    request: z.object({
      productId: docId,
      variantId: docId,
      type: z.enum(['entrada', 'ajuste']),
      quantity: z.number().int().refine((n) => n !== 0, 'La cantidad no puede ser 0'),
      reason: z.string().trim().min(3).max(300),
    }),
    response: z.object({ stock: z.number().int(), reserved: z.number().int() }),
  },

  /** Procesa un CSV ya subido a Storage (`STORAGE_PATHS.inventoryCsv`). */
  importInventoryCsv: {
    request: z.object({ storagePath: z.string().min(1) }),
    response: z.object({
      created: z.number().int().nonnegative(),
      updated: z.number().int().nonnegative(),
      errors: z.array(inventoryCsvError),
    }),
  },

  /** Pedido desde la mesa (usuario anónimo). Valida el token del QR. */
  createKitchenOrder: {
    request: z.object({
      tableId: docId,
      qrToken: z.string().min(16).max(64),
      items: z
        .array(
          z.object({
            menuItemId: docId,
            quantity,
            notes: z.string().trim().max(200).optional(),
          }),
        )
        .min(1)
        .max(40),
      notes: z.string().trim().max(500).optional(),
      paymentMethod: kitchenPaymentMethod,
    }),
    response: z.object({
      kitchenOrderId: docId,
      number: z.number().int().positive(),
      total: cop,
      /** Solo cuando se paga por pasarela. */
      checkout: checkoutSession.nullable(),
    }),
  },

  updateKitchenOrderStatus: {
    request: z.object({ kitchenOrderId: docId, to: kitchenStatus }),
    response: ok,
  },

  /** El cajero marca como pagado en efectivo un pedido de cocina. */
  registerCashPayment: {
    request: z.object({ kitchenOrderId: docId }),
    response: ok,
  },

  closeCashDay: {
    request: z.object({ businessDate, notes: z.string().trim().max(500).optional() }),
    response: z.object({
      efectivo: cop,
      pasarela: cop,
      total: cop,
      ordersCount: z.number().int().nonnegative(),
    }),
  },

  purchaseMembership: {
    request: z.object({ planId: docId }),
    response: z.object({ checkout: checkoutSession }),
  },
} as const satisfies Record<string, CallableContract>;

export type CallableName = keyof typeof CALLABLES;
/** Lo que manda el front (antes de defaults y transformaciones). */
export type CallableRequest<N extends CallableName> = z.input<(typeof CALLABLES)[N]['request']>;
/** Lo que devuelve la Function. */
export type CallableResponse<N extends CallableName> = z.output<(typeof CALLABLES)[N]['response']>;
