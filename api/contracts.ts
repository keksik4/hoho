import { z } from 'zod';
import type { RequestBody } from '../shared/contract.ts';

export const user = z.enum(['max', 'ola']);
export type User = z.infer<typeof user>;
export const switchUser = z.strictObject({ user });
export const confirmation = z.strictObject({ proposalId: z.uuid() });

const text = z.string().trim().min(1).max(2000);
const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
export const request = z.strictObject({
  message: text,
  intent: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('verify'), offerId: identifier, text }),
    z.strictObject({
      kind: z.literal('buy'), offerId: identifier,
      limitGrosz: z.number().int().positive().max(10_000_000),
    }),
    z.strictObject({ kind: z.literal('transfer'), ticketId: identifier, recipient: user }),
  ]),
}) satisfies z.ZodType<RequestBody>;

export class ClientError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function asInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ClientError(400, 'Sprawdź dane, długość wiadomości i kwotę. Spróbuj ponownie.');
  }
  return result.data;
}
