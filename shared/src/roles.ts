import { z } from 'zod';

/** Los cuatro roles del contrato (cláusula 2, Módulo B0). */
export const ROLES = ['admin', 'cajero', 'cocina', 'cliente'] as const;
export const role = z.enum(ROLES);
export type Role = z.infer<typeof role>;

/** Roles del personal: se asignan con el custom claim `role`. Un usuario sin claim es `cliente`. */
export const STAFF_ROLES = ['admin', 'cajero', 'cocina'] as const satisfies readonly Role[];

/** Lee el rol desde los custom claims del token de Firebase Auth. */
export function roleFromClaims(claims: Readonly<Record<string, unknown>> | null | undefined): Role {
  const parsed = role.safeParse(claims?.role);
  return parsed.success ? parsed.data : 'cliente';
}

/**
 * Qué puede hacer cada rol. Es la fuente para las reglas de Firestore, las Functions,
 * las guardas del front y los tests: si cambia aquí, cambia en todos lados.
 */
export const CAPABILITIES = [
  'catalogo.gestionar',
  'inventario.ajustar',
  'inventario.importar',
  'pedidos.gestionar',
  'envios.gestionar',
  'membresia.gestionar',
  'menu.gestionar',
  'menu.marcarAgotado',
  'mesas.gestionar',
  'cocina.verPedidos',
  'cocina.cambiarEstado',
  'caja.registrarPago',
  'caja.cerrarDia',
  'estadisticas.ver',
  'usuarios.asignarRol',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const CAPABILITIES_BY_ROLE: Readonly<Record<Role, readonly Capability[]>> = {
  admin: CAPABILITIES,
  cajero: ['cocina.verPedidos', 'caja.registrarPago', 'caja.cerrarDia'],
  cocina: ['cocina.verPedidos', 'cocina.cambiarEstado', 'menu.marcarAgotado'],
  cliente: [],
};

export function can(who: Role, capability: Capability): boolean {
  return CAPABILITIES_BY_ROLE[who].includes(capability);
}

export function capabilitiesOf(who: Role): readonly Capability[] {
  return CAPABILITIES_BY_ROLE[who];
}
