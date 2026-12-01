import { randomUUID } from 'node:crypto';
import { COLLECTIONS, userProfile } from '@topdeck/shared';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';
import { beforeAll, describe, expect, it } from 'vitest';
import { applyRole, assignRole, type Caller } from '../src/users/roles';
import { PROJECT_ID } from './env';

beforeAll(() => {
  if (!getApps().length) initializeApp({ projectId: PROJECT_ID });
});

async function newUser(claims?: Record<string, unknown>) {
  const uid = `t-${randomUUID()}`;
  await getAuth().createUser({ uid, email: `${uid}@topdeck.test`, displayName: 'Persona de prueba' });
  if (claims) await getAuth().setCustomUserClaims(uid, claims);
  return uid;
}

const caller = (uid: string, role?: string): Caller => ({ uid, token: role ? { role } : {} });
const claimsOf = async (uid: string) => (await getAuth().getUser(uid)).customClaims ?? {};
const profileOf = async (uid: string) => (await getFirestore().collection(COLLECTIONS.users).doc(uid).get()).data();

async function expectHttpsError(promise: Promise<unknown>, code: HttpsError['code']) {
  await expect(promise).rejects.toBeInstanceOf(HttpsError);
  await expect(promise).rejects.toMatchObject({ code });
}

describe('setUserRole', () => {
  it('el admin le da un rol a otro usuario: claim y espejo en users/{uid}', async () => {
    const admin = await newUser({ role: 'admin' });
    const uid = await newUser();

    await assignRole(caller(admin, 'admin'), { uid, role: 'cocina' });

    expect(await claimsOf(uid)).toEqual({ role: 'cocina' });
    const profile = await profileOf(uid);
    expect(userProfile.parse(profile)).toMatchObject({ role: 'cocina', displayName: 'Persona de prueba' });
  });

  it('pasar a cliente quita el claim, conserva los demás y cierra sus sesiones', async () => {
    const admin = await newUser({ role: 'admin' });
    const uid = await newUser({ role: 'cajero', beta: true });
    const before = (await getAuth().getUser(uid)).tokensValidAfterTime;

    await new Promise((resolve) => setTimeout(resolve, 1100));
    await assignRole(caller(admin, 'admin'), { uid, role: 'cliente' });

    expect(await claimsOf(uid)).toEqual({ beta: true });
    expect((await profileOf(uid))?.role).toBe('cliente');
    expect((await getAuth().getUser(uid)).tokensValidAfterTime).not.toBe(before);
  });

  it('actualiza el rol de un perfil que ya existe sin tocar lo demás', async () => {
    const admin = await newUser({ role: 'admin' });
    const uid = await newUser();
    await applyRole(uid, 'cocina');
    await getFirestore().collection(COLLECTIONS.users).doc(uid).update({ phone: '3001234567' });

    await assignRole(caller(admin, 'admin'), { uid, role: 'cajero' });

    expect(await profileOf(uid)).toMatchObject({ role: 'cajero', phone: '3001234567' });
  });

  it('sin sesión: unauthenticated', async () => {
    await expectHttpsError(assignRole(undefined, { uid: 'x', role: 'admin' }), 'unauthenticated');
  });

  it.each(['cajero', 'cocina', undefined])('con rol %s: permission-denied', async (role) => {
    const uid = await newUser();
    await expectHttpsError(assignRole(caller('alguien', role), { uid, role: 'admin' }), 'permission-denied');
    expect(await claimsOf(uid)).toEqual({});
  });

  it('el admin no puede cambiar su propio rol', async () => {
    const admin = await newUser({ role: 'admin' });
    await expectHttpsError(assignRole(caller(admin, 'admin'), { uid: admin, role: 'cliente' }), 'failed-precondition');
    expect(await claimsOf(admin)).toEqual({ role: 'admin' });
  });

  it('un uid que no existe: not-found', async () => {
    await expectHttpsError(assignRole(caller('admin', 'admin'), { uid: 'no-existe', role: 'cocina' }), 'not-found');
  });

  it('un usuario anónimo (sin correo) no recibe rol', async () => {
    const uid = `t-${randomUUID()}`;
    await getAuth().createUser({ uid });
    await expectHttpsError(assignRole(caller('admin', 'admin'), { uid, role: 'cocina' }), 'failed-precondition');
  });
});
