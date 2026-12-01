import { readFileSync, writeFileSync } from 'node:fs';
import { ROLES, capabilitiesOf } from '@topdeck/shared';

/** Archivos de reglas que llevan la matriz de permisos de `shared/src/roles.ts`. */
export const RULES_FILES = ['firestore.rules', 'storage.rules'].map(
  (name) => new URL(`../../${name}`, import.meta.url),
);

const START = '// <capacidades>';
const END = '// </capacidades>';
const BLOCK = new RegExp(`( *)${START}[\\s\\S]*?${END}`);

/** El bloque `capabilities()` de las reglas, generado desde `CAPABILITIES_BY_ROLE`. */
export function renderCapabilities(indent: string): string {
  const rows = ROLES.map((role) => {
    const caps = capabilitiesOf(role).map((cap) => `'${cap}'`);
    return `${indent}    '${role}': [${caps.join(', ')}],`;
  });
  return [
    `${indent}${START} Generado desde shared/src/roles.ts con \`npm run rules:sync\`: no se edita a mano.`,
    `${indent}function capabilities() {`,
    `${indent}  return {`,
    ...rows,
    `${indent}  };`,
    `${indent}}`,
    `${indent}${END}`,
  ].join('\n');
}

/** Devuelve el archivo con el bloque regenerado. */
export function syncedRules(source: string): string {
  const match = BLOCK.exec(source);
  if (!match) throw new Error(`Falta el bloque ${START} … ${END}`);
  return source.replace(BLOCK, renderCapabilities(match[1] ?? ''));
}

export function syncRulesFiles(): string[] {
  const changed: string[] = [];
  for (const file of RULES_FILES) {
    const source = readFileSync(file, 'utf8');
    const synced = syncedRules(source);
    if (synced !== source) {
      writeFileSync(file, synced);
      changed.push(file.pathname);
    }
  }
  return changed;
}
