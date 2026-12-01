import { contractCall } from '../lib/contract';
import { assignRole } from './roles';

/** Admin asigna un rol a otro usuario. El usuario ve el cambio al refrescar su token. */
export const setUserRole = contractCall('setUserRole', async (input, request) => {
  await assignRole(request.auth, input);
  return { ok: true };
});
