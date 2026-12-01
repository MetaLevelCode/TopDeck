import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Role } from '@topdeck/shared';

export const PROJECT_ID = 'demo-topdeck';

/** Levanta el entorno de reglas con los archivos del repo. Los puertos salen de `firebase emulators:exec`. */
export function rulesEnvironment(): Promise<RulesTestEnvironment> {
  const rules = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: rules('firestore.rules') },
    storage: { rules: rules('storage.rules') },
  });
}

/** uid de prueba de cada rol: `u-admin`, `u-cocina`… */
export const uidOf = (role: Role) => `u-${role}`;

/** Sesión de un usuario con el rol dado, como la dejaría Firebase Auth con el custom claim. */
export function as(env: RulesTestEnvironment, role: Role | null) {
  if (role === null) return env.unauthenticatedContext();
  const uid = uidOf(role);
  const claims = role === 'cliente' ? {} : { role };
  return env.authenticatedContext(uid, { ...claims, email: `${uid}@topdeck.test` });
}
