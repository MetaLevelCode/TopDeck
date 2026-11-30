import { describe, expect, it } from 'vitest';
import {
  canTransition,
  initialKitchenStatus,
  isFinal,
  KITCHEN_STATUSES,
  KITCHEN_TRANSITIONS,
  nextStatuses,
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
  PAYMENT_STATUSES,
  PAYMENT_TRANSITIONS,
} from '../src';

describe('pedidos de tienda', () => {
  it('solo el sistema (webhook) marca un pedido como pagado', () => {
    expect(canTransition(ORDER_TRANSITIONS, 'pendiente_pago', 'pagado', 'sistema')).toBe(true);
    expect(canTransition(ORDER_TRANSITIONS, 'pendiente_pago', 'pagado', 'admin')).toBe(false);
    expect(canTransition(ORDER_TRANSITIONS, 'pendiente_pago', 'pagado', 'cliente')).toBe(false);
  });

  it('el cliente puede cancelar solo mientras no ha pagado', () => {
    expect(canTransition(ORDER_TRANSITIONS, 'pendiente_pago', 'cancelado', 'cliente')).toBe(true);
    expect(canTransition(ORDER_TRANSITIONS, 'pagado', 'cancelado', 'cliente')).toBe(false);
  });

  it('el admin avanza pagado → preparando → enviado → entregado', () => {
    expect(nextStatuses(ORDER_TRANSITIONS, 'pagado', 'admin')).toEqual(['preparando', 'cancelado']);
    expect(nextStatuses(ORDER_TRANSITIONS, 'preparando', 'admin')).toEqual(['enviado', 'cancelado']);
    expect(nextStatuses(ORDER_TRANSITIONS, 'enviado', 'admin')).toEqual(['entregado']);
  });

  it('no se salta pasos', () => {
    expect(canTransition(ORDER_TRANSITIONS, 'pagado', 'entregado', 'admin')).toBe(false);
  });

  it('entregado, cancelado y vencido son finales', () => {
    expect(ORDER_STATUSES.filter((s) => isFinal(ORDER_TRANSITIONS, s))).toEqual([
      'entregado',
      'cancelado',
      'expirado',
    ]);
  });
});

describe('pedidos de cocina', () => {
  it('efectivo entra directo a cocina; pasarela espera el pago', () => {
    expect(initialKitchenStatus('efectivo')).toBe('en_espera');
    expect(initialKitchenStatus('pasarela')).toBe('pendiente_pago');
    expect(canTransition(KITCHEN_TRANSITIONS, 'pendiente_pago', 'en_espera', 'sistema')).toBe(true);
    expect(canTransition(KITCHEN_TRANSITIONS, 'pendiente_pago', 'en_espera', 'cocina')).toBe(false);
  });

  it('cocina mueve los estados del contrato: en espera → en preparación → listo → entregado', () => {
    expect(nextStatuses(KITCHEN_TRANSITIONS, 'en_espera', 'cocina')).toEqual(['en_preparacion']);
    expect(nextStatuses(KITCHEN_TRANSITIONS, 'en_preparacion', 'cocina')).toEqual(['listo']);
    expect(nextStatuses(KITCHEN_TRANSITIONS, 'listo', 'cocina')).toEqual(['entregado']);
  });

  it('cocina no cancela; caja sí, antes de que se prepare', () => {
    expect(canTransition(KITCHEN_TRANSITIONS, 'en_espera', 'cancelado', 'cocina')).toBe(false);
    expect(canTransition(KITCHEN_TRANSITIONS, 'en_espera', 'cancelado', 'cajero')).toBe(true);
    expect(canTransition(KITCHEN_TRANSITIONS, 'en_preparacion', 'cancelado', 'cajero')).toBe(false);
  });

  it('un cliente de mesa no mueve estados', () => {
    for (const s of KITCHEN_STATUSES) {
      expect(nextStatuses(KITCHEN_TRANSITIONS, s, 'cliente')).toEqual([]);
    }
  });
});

describe('pagos', () => {
  it('solo el sistema mueve un pago', () => {
    for (const from of PAYMENT_STATUSES) {
      for (const actor of ['admin', 'cajero', 'cocina', 'cliente'] as const) {
        expect(nextStatuses(PAYMENT_TRANSITIONS, from, actor)).toEqual([]);
      }
    }
  });
});
