import type { Role } from './roles';

/**
 * Una sola app web con áreas por ruta (ADR 0002). Cada área carga su propio código
 * y la protege su rol.
 */
export const ROUTES = {
  tienda: {
    inicio: '/',
    catalogo: '/catalogo',
    producto: '/producto/:slug',
    carrito: '/carrito',
    checkout: '/checkout',
    pedidos: '/pedidos',
    pedido: '/pedidos/:orderId',
    membresia: '/membresia',
    cuenta: '/cuenta',
    entrar: '/entrar',
  },
  mesa: '/mesa/:tableId',
  admin: {
    inicio: '/admin',
    productos: '/admin/productos',
    inventario: '/admin/inventario',
    cargaCsv: '/admin/inventario/carga',
    pedidos: '/admin/pedidos',
    envios: '/admin/envios',
    membresia: '/admin/membresia',
    menu: '/admin/menu',
    mesas: '/admin/mesas',
    usuarios: '/admin/usuarios',
    estadisticas: '/admin/estadisticas',
  },
  cocina: '/cocina',
  caja: '/caja',
} as const;

export type Area = 'tienda' | 'mesa' | 'admin' | 'cocina' | 'caja';

/** Quién entra a cada área. `publico` = sin login (la mesa usa una sesión anónima). */
export const AREA_ACCESS: Readonly<Record<Area, 'publico' | readonly Role[]>> = {
  tienda: 'publico',
  mesa: 'publico',
  admin: ['admin'],
  cocina: ['cocina', 'admin'],
  caja: ['cajero', 'admin'],
};

export function canEnter(area: Area, who: Role | null): boolean {
  const access = AREA_ACCESS[area];
  return access === 'publico' || (who !== null && access.includes(who));
}

/** Llena los `:parametros` de una ruta: `fillRoute(ROUTES.tienda.pedido, { orderId: 'abc' })`. */
export function fillRoute(path: string, params: Readonly<Record<string, string>>): string {
  return path.replace(/:([A-Za-z]+)/g, (_, key: string) => {
    const value = params[key];
    if (value === undefined) throw new Error(`Falta el parámetro "${key}" para ${path}`);
    return encodeURIComponent(value);
  });
}
