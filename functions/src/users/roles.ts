import { COLLECTIONS, STAFF_ROLES, can, roleFromClaims, userProfile, type Role } from '@topdeck/shared';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';

/** Quien llama a la Function: lo que Firebase deja en `request.auth`. */
export interface Caller {
  uid: string;
  token: Readonly<Record<string, unknown>>;
}

const isStaff = (role: Role) => (STAFF_ROLES as readonly Role[]).includes(role);

/**
 * Asigna `role` al usuario `uid`: el custom claim, que es el que manda, y el espejo en `users/{uid}`.
 * No revisa quién lo pide: eso lo hace `assignRole`. La usan la Function y el script del primer admin.
 */
export async function applyRole(uid: string, role: Role): Promise<void> {
  const auth = getAuth();
  const user = await auth.getUser(uid).catch(() => {
    throw new HttpsError('not-found', 'No existe un usuario con ese uid.');
  });
  if (!user.email) {
    throw new HttpsError('failed-precondition', 'El usuario no tiene correo: no se le puede asignar un rol.');
  }

  const previous = roleFromClaims(user.customClaims);
  // 'cliente' no lleva claim: sin claim, `roleFromClaims` devuelve 'cliente'.
  const otherClaims: Record<string, unknown> = { ...user.customClaims };
  delete otherClaims.role;
  await auth.setCustomUserClaims(uid, role === 'cliente' ? otherClaims : { ...otherClaims, role });

  // El token que ya tiene sigue valiendo hasta una hora. Si pierde o cambia permisos de personal,
  // se le cierran las sesiones para que no siga usando los anteriores.
  if (isStaff(previous) && previous !== role) await auth.revokeRefreshTokens(uid);

  const ref = getFirestore().collection(COLLECTIONS.users).doc(uid);
  await getFirestore().runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (snapshot.exists) {
      tx.update(ref, { role });
      return;
    }
    const profile = userProfile.parse({
      displayName: user.displayName?.trim() || user.email!.split('@')[0],
      email: user.email,
      role,
      createdAt: Timestamp.now(),
    });
    tx.set(ref, profile);
  });
}

/** Lo que hace `setUserRole`: revisa que quien llama pueda asignar roles y luego aplica el cambio. */
export async function assignRole(caller: Caller | undefined, input: { uid: string; role: Role }): Promise<void> {
  if (!caller) throw new HttpsError('unauthenticated', 'Inicia sesión para asignar roles.');
  if (!can(roleFromClaims(caller.token), 'usuarios.asignarRol')) {
    throw new HttpsError('permission-denied', 'Solo un admin puede asignar roles.');
  }
  // Sin esto, el único admin podría quitarse el rol y dejar la tienda sin nadie que lo devuelva.
  if (caller.uid === input.uid) {
    throw new HttpsError('failed-precondition', 'No puedes cambiar tu propio rol; pídeselo a otro admin.');
  }
  await applyRole(input.uid, input.role);
}
