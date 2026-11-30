import { describe, expect, it } from 'vitest';
import { applyMovement, availableUnits, InventoryError, inventoryCsvRow, isLowStock } from '../src';

describe('applyMovement', () => {
  const s = { stock: 5, reserved: 2 };

  it('una entrada suma stock', () => {
    expect(applyMovement(s, 'entrada', 3)).toEqual({ stock: 8, reserved: 2 });
  });

  it('una reserva aparta lo disponible y no más', () => {
    expect(applyMovement(s, 'reserva', 3)).toEqual({ stock: 5, reserved: 5 });
    expect(() => applyMovement(s, 'reserva', 4)).toThrow(InventoryError);
  });

  it('pagar convierte la reserva en venta', () => {
    expect(applyMovement(s, 'venta', 2)).toEqual({ stock: 3, reserved: 0 });
    expect(() => applyMovement(s, 'venta', 3)).toThrow('Una venta debe salir de una reserva');
  });

  it('cancelar o vencer libera la reserva', () => {
    expect(applyMovement(s, 'liberacion', 2)).toEqual({ stock: 5, reserved: 0 });
    expect(() => applyMovement(s, 'liberacion', 3)).toThrow(InventoryError);
  });

  it('un ajuste puede restar, pero no por debajo de lo reservado', () => {
    expect(applyMovement(s, 'ajuste', -3)).toEqual({ stock: 2, reserved: 2 });
    expect(() => applyMovement(s, 'ajuste', -4)).toThrow(InventoryError);
  });

  it('rechaza cantidades negativas fuera de un ajuste, cero y decimales', () => {
    expect(() => applyMovement(s, 'entrada', -1)).toThrow(InventoryError);
    expect(() => applyMovement(s, 'entrada', 0)).toThrow(InventoryError);
    expect(() => applyMovement(s, 'entrada', 1.5)).toThrow(InventoryError);
  });

  it('las alertas de stock bajo miran lo disponible, no el stock bruto', () => {
    expect(availableUnits(s)).toBe(3);
    expect(isLowStock({ ...s, lowStockThreshold: 3 })).toBe(true);
    expect(isLowStock({ ...s, lowStockThreshold: 2 })).toBe(false);
  });
});

describe('fila del CSV de inventario', () => {
  const single = {
    sku: 'mh3-123-nm-en-f',
    juego: 'magic',
    tipo: 'single',
    nombre: 'Sheoldred, the Apocalypse',
    set_codigo: 'DMU',
    set_nombre: 'Dominaria United',
    numero: '107',
    condicion: 'NM',
    idioma: 'en',
    acabado: 'foil',
    precio: '350000',
    cantidad: '2',
  };

  it('convierte texto a números y normaliza el SKU', () => {
    const row = inventoryCsvRow.parse(single);
    expect(row.precio).toBe(350000);
    expect(row.cantidad).toBe(2);
    expect(row.sku).toBe('MH3-123-NM-EN-F');
  });

  it('un single sin condición no pasa', () => {
    expect(inventoryCsvRow.safeParse({ ...single, condicion: '' }).success).toBe(false);
  });

  it('un sellado no necesita set ni condición', () => {
    const sealed = {
      sku: 'DSK-PBB',
      juego: 'magic',
      tipo: 'sellado',
      nombre: 'Duskmourn Play Booster Box',
      set_codigo: '',
      set_nombre: '',
      numero: '',
      condicion: '',
      idioma: '',
      acabado: '',
      precio: '620000',
      cantidad: '4',
    };
    expect(inventoryCsvRow.safeParse(sealed).success).toBe(true);
  });

  it('rechaza precios con decimales', () => {
    expect(inventoryCsvRow.safeParse({ ...single, precio: '350000.5' }).success).toBe(false);
  });
});
