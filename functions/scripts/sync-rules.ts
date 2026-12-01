/** Copia la matriz de permisos de shared/src/roles.ts a firestore.rules y storage.rules. */
import { syncRulesFiles } from './rules-capabilities';

const changed = syncRulesFiles();
console.log(changed.length ? `Actualizado: ${changed.join(', ')}` : 'Las reglas ya estaban al día.');
