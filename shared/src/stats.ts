import { z } from 'zod';
import { businessDate, cop, docId, timestamp } from './common';

/** Lo vendido de un producto o plato en el día. */
export const soldItem = z.object({
  name: z.string(),
  quantity: z.number().int().nonnegative(),
  revenue: cop,
});

const channelStats = z.object({
  orders: z.number().int().nonnegative(),
  revenue: cop,
  /** Clave: variantId en la tienda, menuItemId en la cocina. */
  items: z.record(docId, soldItem),
});

/**
 * `dailyStats/{businessDate}`: un agregado por día que escriben las Functions cuando un pedido
 * queda pagado. Las vistas de semana y mes suman días; así no se leen todos los pedidos cada vez.
 */
export const dailyStats = z.object({
  businessDate,
  tienda: channelStats,
  cocina: channelStats,
  updatedAt: timestamp,
});
export type DailyStats = z.infer<typeof dailyStats>;
export type ChannelStats = z.infer<typeof channelStats>;

/** Suma varios días de un canal y ordena lo más vendido por unidades. */
export function sumChannel(days: ReadonlyArray<ChannelStats>): {
  orders: number;
  revenue: number;
  top: Array<{ id: string; name: string; quantity: number; revenue: number }>;
} {
  const items = new Map<string, { name: string; quantity: number; revenue: number }>();
  let orders = 0;
  let revenue = 0;
  for (const day of days) {
    orders += day.orders;
    revenue += day.revenue;
    for (const [id, item] of Object.entries(day.items)) {
      const acc = items.get(id) ?? { name: item.name, quantity: 0, revenue: 0 };
      acc.quantity += item.quantity;
      acc.revenue += item.revenue;
      items.set(id, acc);
    }
  }
  const top = [...items.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue);
  return { orders, revenue, top };
}
