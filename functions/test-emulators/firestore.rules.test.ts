import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { COLLECTIONS as C, ROLES, can, type Capability, type Role } from '@topdeck/shared';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { as, rulesEnvironment, uidOf } from './env';

let env: RulesTestEnvironment;
const db = (role: Role | null): Firestore => as(env, role).firestore() as unknown as Firestore;

beforeAll(async () => {
  env = await rulesEnvironment();
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const f = context.firestore() as unknown as Firestore;
    const cliente = uidOf('cliente');
    const docs: [string, Record<string, unknown>][] = [
      [`${C.users}/${cliente}`, { displayName: 'Cliente', email: `${cliente}@topdeck.test`, role: 'cliente' }],
      [`${C.users}/otro`, { displayName: 'Otro', email: 'otro@topdeck.test', role: 'cliente' }],
      [`${C.products}/activo`, { name: 'Sol Ring', active: true }],
      [`${C.products}/inactivo`, { name: 'Viejo', active: false }],
      [`${C.products}/activo/${C.variants}/v1`, { price: 9000, stock: 3, reserved: 0, active: true }],
      [`${C.inventoryMovements}/m1`, { type: 'entrada', quantity: 3 }],
      [`${C.shippingZones}/pereira`, { name: 'Pereira', cost: 8000, active: true }],
      [`${C.orders}/propio`, { customerUid: cliente }],
      [`${C.orders}/ajeno`, { customerUid: 'otro' }],
      [`${C.payments}/propio`, { payerUid: cliente }],
      [`${C.membershipPlans}/mensual`, { name: 'Mensual', active: true }],
      [`${C.memberships}/propia`, { uid: cliente }],
      [`${C.menuCategories}/bebidas`, { name: 'Bebidas', active: true }],
      [`${C.menuItems}/cafe`, { name: 'Café', price: 5000, available: true, active: true }],
      [`${C.tables}/mesa-1`, { number: 1, qrToken: 'a'.repeat(32), active: true }],
      [`${C.kitchenOrders}/propio`, { clientUid: cliente }],
      [`${C.kitchenOrders}/ajeno`, { clientUid: 'otro' }],
      [`${C.cashClosings}/2026-12-01`, { totals: { total: 0 } }],
      [`${C.dailyStats}/2026-12-01`, { tienda: {} }],
      [`${C.paymentEvents}/falso_e1`, { processedAt: 1 }],
      [`${C.counters}/orders`, { value: 7 }],
    ];
    await Promise.all(docs.map(([path, data]) => setDoc(doc(f, path), data)));
  });
});

/**
 * Cada acción, con el permiso de shared/src/roles.ts que la habilita. Se prueba con los cuatro roles:
 * pasa si el rol tiene el permiso y falla si no. Si cambia la matriz de roles, estos tests la siguen.
 */
const GUARDED: [string, Capability, (f: Firestore) => Promise<unknown>][] = [
  ['leer un producto inactivo', 'catalogo.gestionar', (f) => getDoc(doc(f, C.products, 'inactivo'))],
  ['crear un producto', 'catalogo.gestionar', (f) => setDoc(doc(f, C.products, 'nuevo'), { name: 'X', active: true })],
  ['cambiar el precio de una variante', 'catalogo.gestionar', (f) => updateDoc(doc(f, C.products, 'activo', C.variants, 'v1'), { price: 10000 })],
  ['leer el libro de inventario', 'inventario.ajustar', (f) => getDoc(doc(f, C.inventoryMovements, 'm1'))],
  ['leer un pedido ajeno', 'pedidos.gestionar', (f) => getDoc(doc(f, C.orders, 'ajeno'))],
  ['crear una zona de envío', 'envios.gestionar', (f) => setDoc(doc(f, C.shippingZones, 'nueva'), { name: 'Z', cost: 0, active: true })],
  ['editar un plan de membresía', 'membresia.gestionar', (f) => updateDoc(doc(f, C.membershipPlans, 'mensual'), { price: 60000 })],
  ['cambiar el precio de un plato', 'menu.gestionar', (f) => updateDoc(doc(f, C.menuItems, 'cafe'), { price: 6000 })],
  ['crear una categoría del menú', 'menu.gestionar', (f) => setDoc(doc(f, C.menuCategories, 'nueva'), { name: 'N', active: true })],
  ['marcar un plato agotado', 'menu.marcarAgotado', (f) => updateDoc(doc(f, C.menuItems, 'cafe'), { available: false })],
  ['leer una mesa (con su token)', 'mesas.gestionar', (f) => getDoc(doc(f, C.tables, 'mesa-1'))],
  ['leer un pedido de cocina ajeno', 'cocina.verPedidos', (f) => getDoc(doc(f, C.kitchenOrders, 'ajeno'))],
  ['leer un cierre de caja', 'caja.cerrarDia', (f) => getDoc(doc(f, C.cashClosings, '2026-12-01'))],
  ['leer las estadísticas', 'estadisticas.ver', (f) => getDoc(doc(f, C.dailyStats, '2026-12-01'))],
  ['leer el perfil de otro usuario', 'usuarios.asignarRol', (f) => getDoc(doc(f, C.users, 'otro'))],
];

describe('cada acción la puede hacer solo el rol con el permiso', () => {
  const cases = GUARDED.flatMap(([action, capability, run]) =>
    ROLES.map((role) => [role, can(role, capability) ? 'puede' : 'no puede', action, run] as const),
  );
  it.each(cases)('%s %s %s', async (role, verdict, _action, run) => {
    await (verdict === 'puede' ? assertSucceeds : assertFails)(run(db(role)));
  });

  it.each(GUARDED)('sin sesión no se puede %s', async (_action, _capability, run) => {
    await assertFails(run(db(null)));
  });

  it('un rol que no existe en el contrato no tiene permisos', async () => {
    const f = env.authenticatedContext('u-gerente', { role: 'gerente' }).firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(f, C.dailyStats, '2026-12-01')));
  });
});

describe('tienda pública', () => {
  it('sin sesión se lee lo activo del catálogo, las zonas, los planes y el menú', async () => {
    const f = db(null);
    await assertSucceeds(getDoc(doc(f, C.products, 'activo')));
    await assertSucceeds(getDoc(doc(f, C.products, 'activo', C.variants, 'v1')));
    await assertSucceeds(getDoc(doc(f, C.shippingZones, 'pereira')));
    await assertSucceeds(getDoc(doc(f, C.membershipPlans, 'mensual')));
    await assertSucceeds(getDoc(doc(f, C.menuCategories, 'bebidas')));
    await assertSucceeds(getDoc(doc(f, C.menuItems, 'cafe')));
  });

  it('una consulta del catálogo debe filtrar por active', async () => {
    const f = db(null);
    await assertSucceeds(getDocs(query(collection(f, C.products), where('active', '==', true))));
    await assertFails(getDocs(collection(f, C.products)));
  });
});

describe('dinero y stock solo los escriben las Functions', () => {
  it.each([
    ['cambiar el stock de una variante', (f: Firestore) => updateDoc(doc(f, C.products, 'activo', C.variants, 'v1'), { stock: 99 })],
    ['cambiar lo reservado', (f: Firestore) => updateDoc(doc(f, C.products, 'activo', C.variants, 'v1'), { reserved: 1 })],
    ['crear una variante con stock', (f: Firestore) => setDoc(doc(f, C.products, 'activo', C.variants, 'v2'), { price: 1, stock: 5, reserved: 0, active: true })],
    ['borrar un producto', (f: Firestore) => deleteDoc(doc(f, C.products, 'activo'))],
    ['crear un pedido', (f: Firestore) => setDoc(doc(f, C.orders, 'x'), { customerUid: uidOf('admin') })],
    ['marcar un pedido pagado', (f: Firestore) => updateDoc(doc(f, C.orders, 'propio'), { status: 'pagado' })],
    ['escribir un pago', (f: Firestore) => setDoc(doc(f, C.payments, 'x'), { status: 'aprobado' })],
    ['escribir un movimiento de inventario', (f: Firestore) => setDoc(doc(f, C.inventoryMovements, 'x'), { quantity: 1 })],
    ['escribir un pedido de cocina', (f: Firestore) => updateDoc(doc(f, C.kitchenOrders, 'propio'), { status: 'listo' })],
    ['cerrar la caja', (f: Firestore) => setDoc(doc(f, C.cashClosings, '2026-12-02'), { totals: {} })],
    ['escribir estadísticas', (f: Firestore) => setDoc(doc(f, C.dailyStats, '2026-12-02'), {})],
    ['leer los eventos de la pasarela', (f: Firestore) => getDoc(doc(f, C.paymentEvents, 'falso_e1'))],
    ['mover un consecutivo', (f: Firestore) => updateDoc(doc(f, C.counters, 'orders'), { value: 8 })],
  ])('ni el admin puede %s', async (_action, run) => {
    await assertFails(run(db('admin')));
  });

  it('el admin crea una variante con stock en cero', async () => {
    await assertSucceeds(
      setDoc(doc(db('admin'), C.products, 'activo', C.variants, 'v2'), { price: 1000, stock: 0, reserved: 0, active: true }),
    );
  });

  it('cocina no puede cambiar el precio aunque marque el plato agotado', async () => {
    await assertFails(updateDoc(doc(db('cocina'), C.menuItems, 'cafe'), { available: false, price: 1 }));
  });
});

describe('cada cliente ve lo suyo', () => {
  it('lee su pedido, su pago, su membresía y su pedido de mesa', async () => {
    const f = db('cliente');
    await assertSucceeds(getDoc(doc(f, C.orders, 'propio')));
    await assertSucceeds(getDoc(doc(f, C.payments, 'propio')));
    await assertSucceeds(getDoc(doc(f, C.memberships, 'propia')));
    await assertSucceeds(getDoc(doc(f, C.kitchenOrders, 'propio')));
  });

  it('consulta sus pedidos filtrando por su uid, no todos', async () => {
    const f = db('cliente');
    await assertSucceeds(getDocs(query(collection(f, C.orders), where('customerUid', '==', uidOf('cliente')))));
    await assertFails(getDocs(collection(f, C.orders)));
  });

  it('el celular anónimo de la mesa ve su pedido de cocina', async () => {
    const f = env
      .authenticatedContext(uidOf('cliente'), { firebase: { sign_in_provider: 'anonymous' } })
      .firestore() as unknown as Firestore;
    await assertSucceeds(getDoc(doc(f, C.kitchenOrders, 'propio')));
    await assertFails(getDoc(doc(f, C.kitchenOrders, 'ajeno')));
  });
});

describe('perfil de usuario', () => {
  const nuevo = 'u-nuevo';
  const session = () =>
    env.authenticatedContext(nuevo, { email: `${nuevo}@topdeck.test` }).firestore() as unknown as Firestore;
  const profile = (patch: Record<string, unknown> = {}) => ({
    displayName: 'Nueva',
    email: `${nuevo}@topdeck.test`,
    role: 'cliente',
    createdAt: serverTimestamp(),
    ...patch,
  });

  it('el usuario crea su perfil como cliente', async () => {
    await assertSucceeds(setDoc(doc(session(), C.users, nuevo), profile({ phone: '3001234567' })));
  });

  it.each([
    ['con rol de admin', { role: 'admin' }],
    ['con el correo de otro', { email: 'otro@topdeck.test' }],
    ['con un celular inválido', { phone: '12345' }],
    ['con campos de más', { saldo: 1000 }],
  ])('no lo puede crear %s', async (_case, patch) => {
    await assertFails(setDoc(doc(session(), C.users, nuevo), profile(patch)));
  });

  it('no puede crear el perfil de otro', async () => {
    await assertFails(setDoc(doc(session(), C.users, 'otro2'), profile()));
  });

  it('edita su nombre, pero no su rol', async () => {
    const f = db('cliente');
    await assertSucceeds(updateDoc(doc(f, C.users, uidOf('cliente')), { displayName: 'Nuevo nombre' }));
    await assertFails(updateDoc(doc(f, C.users, uidOf('cliente')), { role: 'admin' }));
  });
});
