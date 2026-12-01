import { HttpsError } from 'firebase-functions/https';
import { describe, expect, it } from 'vitest';
import { parseContractRequest } from '../src/lib/contract';

describe('parseContractRequest', () => {
  it('deja pasar una solicitud que cumple el contrato', () => {
    expect(parseContractRequest('setUserRole', { uid: 'abc', role: 'cocina' })).toEqual({
      uid: 'abc',
      role: 'cocina',
    });
  });

  it('rechaza con invalid-argument y dice qué campo falló', () => {
    try {
      parseContractRequest('setUserRole', { uid: 'abc', role: 'gerente' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(HttpsError);
      const httpsError = error as HttpsError;
      expect(httpsError.code).toBe('invalid-argument');
      expect(httpsError.details).toEqual({ issues: [expect.objectContaining({ path: 'role' })] });
    }
  });

  it('rechaza un pedido de mesa con cantidades fraccionarias', () => {
    const order = {
      tableId: 'mesa-1',
      qrToken: 'a'.repeat(24),
      items: [{ menuItemId: 'cafe', quantity: 1.5 }],
      paymentMethod: 'efectivo',
    };
    expect(() => parseContractRequest('createKitchenOrder', order)).toThrow(HttpsError);
    expect(parseContractRequest('createKitchenOrder', { ...order, items: [{ menuItemId: 'cafe', quantity: 2 }] }))
      .toMatchObject({ tableId: 'mesa-1' });
  });
});
