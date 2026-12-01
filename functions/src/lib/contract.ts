import { CALLABLES, type CallableName, type CallableResponse } from '@topdeck/shared';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/https';

/** Lo que recibe el handler: la solicitud ya validada y con los defaults del esquema aplicados. */
export type ContractInput<N extends CallableName> = ReturnType<(typeof CALLABLES)[N]['request']['parse']>;

/**
 * Valida `data` contra `CALLABLES[name].request`. Si no cumple el contrato de datos, responde
 * `invalid-argument` con la lista de campos que fallaron, para que el front pueda mostrarlos.
 */
export function parseContractRequest<N extends CallableName>(name: N, data: unknown): ContractInput<N> {
  const result = CALLABLES[name].request.safeParse(data);
  if (!result.success) {
    throw new HttpsError('invalid-argument', 'La solicitud no cumple el contrato de datos.', {
      issues: result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    });
  }
  return result.data as ContractInput<N>;
}

/**
 * Define una Function del contrato: valida la entrada antes de llamar al handler y la salida antes
 * de responder. Toda Function que el front llama se declara así.
 *
 * ```ts
 * export const setUserRole = contractCall('setUserRole', async ({ uid, role }, request) => { ... });
 * ```
 */
export function contractCall<N extends CallableName>(
  name: N,
  handler: (input: ContractInput<N>, request: CallableRequest<unknown>) => Promise<CallableResponse<N>>,
) {
  return onCall(async (request) => {
    const input = parseContractRequest(name, request.data);
    const output = await handler(input, request);
    return CALLABLES[name].response.parse(output) as CallableResponse<N>;
  });
}
