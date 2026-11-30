/**
 * Nombres de colecciones de Firestore. Nadie escribe un nombre de colección a mano:
 * front, Functions y reglas leen de aquí.
 */
export const COLLECTIONS = {
  users: 'users',
  products: 'products',
  /** Subcolección: `products/{productId}/variants/{variantId}`. */
  variants: 'variants',
  inventoryMovements: 'inventoryMovements',
  orders: 'orders',
  shippingZones: 'shippingZones',
  payments: 'payments',
  paymentEvents: 'paymentEvents',
  membershipPlans: 'membershipPlans',
  memberships: 'memberships',
  menuCategories: 'menuCategories',
  menuItems: 'menuItems',
  tables: 'tables',
  kitchenOrders: 'kitchenOrders',
  cashClosings: 'cashClosings',
  dailyStats: 'dailyStats',
  /** Consecutivos: `counters/orders`, `counters/kitchen_{businessDate}`. Solo los escriben las Functions. */
  counters: 'counters',
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];

export const docPath = {
  variant: (productId: string, variantId: string) =>
    `${COLLECTIONS.products}/${productId}/${COLLECTIONS.variants}/${variantId}`,
  paymentEvent: (provider: string, eventId: string) => `${COLLECTIONS.paymentEvents}/${provider}_${eventId}`,
  orderCounter: () => `${COLLECTIONS.counters}/orders`,
  kitchenCounter: (businessDate: string) => `${COLLECTIONS.counters}/kitchen_${businessDate}`,
} as const;

/** Rutas de Cloud Storage. */
export const STORAGE_PATHS = {
  productImage: (productId: string, file: string) => `productos/${productId}/${file}`,
  menuMedia: (menuItemId: string, file: string) => `menu/${menuItemId}/${file}`,
  /** Los CSV de inventario se suben aquí y G4 los procesa. */
  inventoryCsv: (uid: string, file: string) => `cargas/${uid}/${file}`,
} as const;
