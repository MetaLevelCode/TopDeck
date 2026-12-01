import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { STORAGE_PATHS, type Role } from '@topdeck/shared';
import { getMetadata, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { as, rulesEnvironment, uidOf } from './env';

let env: RulesTestEnvironment;
const storage = (role: Role | null) => as(env, role).storage() as unknown as FirebaseStorage;
const bytes = (size = 16) => new Uint8Array(size);
const upload = (role: Role | null, path: string, contentType: string, size?: number) =>
  uploadBytes(ref(storage(role), path), bytes(size), { contentType });

beforeAll(async () => {
  env = await rulesEnvironment();
  await env.withSecurityRulesDisabled(async (context) => {
    const s = context.storage() as unknown as FirebaseStorage;
    await uploadBytes(ref(s, STORAGE_PATHS.productImage('sol-ring', 'frente.webp')), bytes(), { contentType: 'image/webp' });
  });
});
afterAll(() => env.cleanup());

describe('fotos del catálogo', () => {
  it('cualquiera las ve, sin sesión', async () => {
    await assertSucceeds(getMetadata(ref(storage(null), STORAGE_PATHS.productImage('sol-ring', 'frente.webp'))));
  });

  it('el admin sube imágenes', async () => {
    await assertSucceeds(upload('admin', STORAGE_PATHS.productImage('sol-ring', 'reverso.png'), 'image/png'));
  });

  it.each(['cajero', 'cocina', 'cliente', null] as const)('%s no sube imágenes', async (role) => {
    await assertFails(upload(role, STORAGE_PATHS.productImage('sol-ring', 'x.png'), 'image/png'));
  });

  it('ni el admin sube algo que no sea imagen', async () => {
    await assertFails(upload('admin', STORAGE_PATHS.productImage('sol-ring', 'x.html'), 'text/html'));
  });

  it('ni el admin sube imágenes de 5 MB o más', async () => {
    await assertFails(upload('admin', STORAGE_PATHS.productImage('sol-ring', 'grande.png'), 'image/png', 5 * 1024 * 1024));
  });
});

describe('fotos y videos del menú', () => {
  it('el admin sube un video', async () => {
    await assertSucceeds(upload('admin', STORAGE_PATHS.menuMedia('capuchino', 'video.mp4'), 'video/mp4'));
  });

  it('cocina no sube nada al menú', async () => {
    await assertFails(upload('cocina', STORAGE_PATHS.menuMedia('capuchino', 'foto.jpg'), 'image/jpeg'));
  });
});

describe('CSV de inventario', () => {
  it('el admin sube un CSV a su carpeta', async () => {
    await assertSucceeds(upload('admin', STORAGE_PATHS.inventoryCsv(uidOf('admin'), 'inventario.csv'), 'text/csv'));
  });

  it('no lo sube a la carpeta de otro', async () => {
    await assertFails(upload('admin', STORAGE_PATHS.inventoryCsv('otro', 'inventario.csv'), 'text/csv'));
  });

  it('el cajero no sube inventario', async () => {
    await assertFails(upload('cajero', STORAGE_PATHS.inventoryCsv(uidOf('cajero'), 'inventario.csv'), 'text/csv'));
  });
});
