import { initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/options';

initializeApp();

// Tope de instancias para que un pico o un bucle no dispare la factura del cliente.
// La región se fija cuando se cree el proyecto en la cuenta del cliente (ver "Por confirmar" en
// docs/ARQUITECTURA.md); hasta entonces vale la de Firebase por defecto.
setGlobalOptions({ maxInstances: 10 });

// Cada Function del contrato se exporta desde aquí y se declara con `contractCall` (lib/contract.ts).
export { setUserRole } from './users/setUserRole';
