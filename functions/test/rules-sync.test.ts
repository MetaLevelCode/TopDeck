import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RULES_FILES, syncedRules } from '../scripts/rules-capabilities';

describe('matriz de permisos en las reglas', () => {
  it.each(RULES_FILES.map((file) => [file.pathname.split('/').pop(), file] as const))(
    '%s coincide con shared/src/roles.ts (si falla: npm run rules:sync)',
    (_name, file) => {
      const source = readFileSync(file, 'utf8');
      expect(syncedRules(source)).toBe(source);
    },
  );
});
