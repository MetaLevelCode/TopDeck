/**
 * Crea el primer admin: nadie puede llamar a `setUserRole` hasta que exista uno.
 *
 *   npm run make-admin -- <correo> --project <id-del-proyecto>
 *
 * El usuario ya debe existir (que se registre en la app primero). Contra un proyecto real usa las
 * credenciales de `gcloud auth application-default login` de una cuenta con acceso al proyecto.
 * Con los emuladores arriba, basta `--project demo-topdeck`.
 */
import { parseArgs } from 'node:util';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { applyRole } from '../src/users/roles';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { project: { type: 'string' } },
});
const email = positionals[0];
const projectId = values.project;
if (!email || !projectId) {
  console.error('Uso: npm run make-admin -- <correo> --project <id-del-proyecto>');
  process.exit(1);
}

if (projectId.startsWith('demo-')) process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
if (projectId.startsWith('demo-')) process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';

initializeApp({ projectId });
const user = await getAuth()
  .getUserByEmail(email)
  .catch(() => {
    console.error(`No hay un usuario con el correo ${email} en ${projectId}. Que se registre en la app primero.`);
    process.exit(1);
  });

await applyRole(user.uid, 'admin');
console.log(`${email} ahora es admin en ${projectId}. Verá el rol al volver a iniciar sesión.`);
