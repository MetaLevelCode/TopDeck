import { describe, expect, it } from 'vitest';
import {
  canEnter,
  can,
  CALLABLES,
  cashTotals,
  computeTotals,
  fillRoute,
  formatOrderNumber,
  isMembershipActive,
  membershipPeriod,
  order,
  product,
  roleFromClaims,
  ROUTES,
  searchKey,
  searchTokens,
  sumChannel,
  toBusinessDate,
  variant,
  variantFitsKind,
  variantLabel,
} from '../src';
import { ts } from './helpers';

describe('roles', () => {
  it('sin claim o con un claim raro, el usuario es cliente', () => {
    expect(roleFromClaims(undefined)).toBe('cliente');
    expect(roleFromClaims({ role: 'superadmin' })).toBe('cliente');
    expect(roleFromClaims({ role: 'cocina' })).toBe('cocina');
  });

  it('cada rol hace solo lo suyo', () => {
    expect(can('cocina', 'menu.marcarAgotado')).toBe(true);
    expect(can('cocina', 'caja.cerrarDia')).toBe(false);
    expect(can('cajero', 'caja.cerrarDia')).toBe(true);
    expect(can('cliente', 'cocina.verPedidos')).toBe(false);
    expect(can('admin', 'usuarios.asignarRol')).toBe(true);
  });

  it('las áreas se protegen por rol', () => {
    expect(canEnter('tienda', null)).toBe(true);
    expect(canEnter('admin', 'cajero')).toBe(false);
    expect(canEnter('caja', 'cajero')).toBe(true);
    expect(canEnter('cocina', null)).toBe(false);
  });
});

describe('fechas del negocio', () => {
  it('el día de caja es el de Colombia, no el de UTC', () => {
    // 1 dic 03:00 UTC = 30 nov 22:00 en Bogotá
    expect(toBusinessDate(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11-30');
    expect(toBusinessDate(new Date('2026-12-01T05:00:00Z'))).toBe('2026-12-01');
  });
});

describe('catálogo', () => {
  const base = {
    name: 'Sheoldred, the Apocalypse',
    slug: 'sheoldred-the-apocalypse-dmu',
    game: 'magic',
    images: [],
    active: true,
    searchTokens: [],
    createdAt: ts(),
    updatedAt: ts(),
  };

  it('un single exige set; un sellado no', () => {
    expect(product.safeParse({ ...base, kind: 'single', set: { code: 'DMU', name: 'Dominaria United' } }).success).toBe(true);
    expect(product.safeParse({ ...base, kind: 'single' }).success).toBe(false);
    expect(product.safeParse({ ...base, kind: 'sellado' }).success).toBe(true);
  });

  it('no se puede reservar más de lo que hay', () => {
    const v = {
      productId: 'p1',
      sku: 'DMU-107-NM-EN',
      price: 300000,
      stock: 1,
      reserved: 2,
      lowStockThreshold: 0,
      active: true,
      updatedAt: ts(),
    };
    expect(variant.safeParse(v).success).toBe(false);
    expect(variant.safeParse({ ...v, reserved: 1 }).success).toBe(true);
  });

  it('las variantes de un single llevan condición, idioma y acabado', () => {
    expect(variantFitsKind('single', { condition: 'NM', language: 'en', finish: 'foil' })).toBe(true);
    expect(variantFitsKind('single', { condition: 'NM' })).toBe(false);
    expect(variantFitsKind('sellado', {})).toBe(true);
    expect(variantLabel({ condition: 'NM', language: 'en', finish: 'foil' })).toBe('NM · EN · Foil');
    expect(variantLabel({ condition: 'LP', language: 'es', finish: 'normal' })).toBe('LP · ES');
  });

  it('la búsqueda ignora tildes y mayúsculas', () => {
    const tokens = searchTokens('Éowyn, Lady of Rohan', 'Lord of the Rings');
    expect(tokens).toContain('eo');
    expect(tokens).toContain('eowyn');
    expect(tokens).toContain('rohan');
    expect(searchKey('  ÉOWYN  la ')).toBe('eowyn');
    expect(searchKey('a')).toBeNull();
  });
});

describe('pedidos', () => {
  const item = {
    productId: 'p1',
    variantId: 'v1',
    name: 'Sheoldred',
    variantLabel: 'NM · EN',
    unitPrice: 300000,
    quantity: 2,
    subtotal: 600000,
  };
  const valid = {
    number: 1,
    customerUid: 'u1',
    customerEmail: 'cliente@example.com',
    items: [item],
    subtotal: 600000,
    shippingCost: 15000,
    total: 615000,
    shipping: {
      zoneId: 'pereira',
      zoneName: 'Pereira',
      recipient: { name: 'Cliente de prueba', phone: '3001234567' },
      address: { department: 'Risaralda', city: 'Pereira', line1: 'Calle 1 # 2-3' },
    },
    status: 'pendiente_pago',
    paymentId: null,
    reservedUntil: ts(),
    statusHistory: [{ status: 'pendiente_pago', at: ts(), by: 'u1' }],
    createdAt: ts(),
    updatedAt: ts(),
  };

  it('acepta un pedido que cuadra', () => {
    expect(order.safeParse(valid).success).toBe(true);
  });

  it('rechaza totales que no cuadran', () => {
    expect(order.safeParse({ ...valid, total: 600000 }).success).toBe(false);
    expect(order.safeParse({ ...valid, items: [{ ...item, subtotal: 1 }] }).success).toBe(false);
  });

  it('computeTotals y el número legible', () => {
    expect(computeTotals([{ unitPrice: 1000, quantity: 3 }], 500)).toEqual({ subtotal: 3000, total: 3500 });
    expect(formatOrderNumber(7)).toBe('TD-0007');
  });

  it('createOrder no acepta cantidades en 0 ni pedidos vacíos', () => {
    const req = CALLABLES.createOrder.request;
    const body = {
      items: [{ productId: 'p1', variantId: 'v1', quantity: 1 }],
      shippingZoneId: 'pereira',
      recipient: valid.shipping.recipient,
      address: valid.shipping.address,
    };
    expect(req.safeParse(body).success).toBe(true);
    expect(req.safeParse({ ...body, items: [] }).success).toBe(false);
    expect(req.safeParse({ ...body, items: [{ productId: 'p1', variantId: 'v1', quantity: 0 }] }).success).toBe(false);
  });
});

describe('caja y estadísticas', () => {
  it('el cierre suma solo lo pagado y no cancelado', () => {
    const totals = cashTotals([
      { total: 20000, paymentMethod: 'efectivo', paymentStatus: 'pagado', status: 'entregado' },
      { total: 15000, paymentMethod: 'pasarela', paymentStatus: 'pagado', status: 'listo' },
      { total: 9000, paymentMethod: 'efectivo', paymentStatus: 'pendiente', status: 'en_espera' },
      { total: 5000, paymentMethod: 'efectivo', paymentStatus: 'pagado', status: 'cancelado' },
    ]);
    expect(totals).toEqual({ efectivo: 20000, pasarela: 15000, total: 35000, ordersCount: 2 });
  });

  it('suma días y ordena lo más vendido', () => {
    const day = (qty: number) => ({
      orders: 1,
      revenue: qty * 1000,
      items: { cafe: { name: 'Café', quantity: qty, revenue: qty * 1000 }, te: { name: 'Té', quantity: 1, revenue: 800 } },
    });
    const sum = sumChannel([day(2), day(3)]);
    expect(sum.orders).toBe(2);
    expect(sum.top.at(0)).toEqual({ id: 'cafe', name: 'Café', quantity: 5, revenue: 5000 });
  });
});

describe('membresía', () => {
  it('comprar antes de vencer no hace perder días', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const current = new Date('2026-12-11T00:00:00Z');
    const p = membershipPeriod(30, now, current);
    expect(p.startsAt).toEqual(current);
    expect(p.endsAt).toEqual(new Date('2027-01-10T00:00:00Z'));
    expect(isMembershipActive(p, now)).toBe(false);
    expect(isMembershipActive(p, new Date('2026-12-20T00:00:00Z'))).toBe(true);
  });
});

describe('rutas', () => {
  it('llena parámetros y falla si falta uno', () => {
    expect(fillRoute(ROUTES.tienda.pedido, { orderId: 'abc 1' })).toBe('/pedidos/abc%201');
    expect(() => fillRoute(ROUTES.mesa, {})).toThrow('tableId');
  });
});
