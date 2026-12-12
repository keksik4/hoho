import { z } from 'zod';
import { giftInterests, type RequestBody } from '../shared/shop.ts';
import { isRecipient, type Recipient } from '../shared/recipients.ts';
import { productIds } from './catalog.ts';
import { catalogStores, categoryIds, isLiveId, reference } from './market.ts';

export const user = z.enum(['max', 'ola']);
export const transferRecipient = z.custom<Recipient>(isRecipient);
export type User = z.infer<typeof user>;
export const switchUser = z.strictObject({ user });
export const proposalRef = z.strictObject({ proposalId: z.uuid() });
const text = z.string().max(2000).refine(t => t.trim().length > 0);
const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
const budget = z.number().int().positive().max(10_000_000);
const interests = z.array(z.enum(giftInterests)).min(1).max(4).refine(tags => new Set(tags).size === tags.length);
const inspiration = z.strictObject({
  interests: z.union([interests, z.tuple([])]), limitGrosz: budget, others: z.array(interests).max(7).optional(),
  mode: z.enum(['product', 'ideas']).optional(),
  ageGroup: z.enum(['child', 'teen', 'adult', 'senior']).optional(),
  gender: z.enum(['female', 'male', 'other']).optional(),
  focus: z.array(z.array(z.enum(categoryIds)).max(4)).max(8).optional(),
}).refine(form => (form.interests.length || form.mode) && (!form.focus || form.focus.length === 1 + (form.others?.length ?? 0)))
  .refine(form => !form.mode || !form.others?.length);
export const confirmation = proposalRef.extend({
  method: z.enum(['blik', 'visa', 'mastercard', 'gift']).optional(),
  giftItemId: identifier.optional(),
});
export const request = z.strictObject({
  message: text,
  intent: z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('assist'), includeUsed: z.boolean().optional(),
      occasion: z.literal('christmas').optional(),
      inspiration: inspiration.optional(),
      stores: z.array(z.enum(catalogStores)).max(catalogStores.length).optional(),
    }),
    z.strictObject({ kind: z.literal('verify'), offerId: identifier, text }),
    z.strictObject({
      kind: z.literal('buy'),
      productId: z.string().max(68).refine(id => productIds.some(key => key === id) || isLiveId(id) || !!reference(id)),
      limitGrosz: budget,
      maxDeliveryDays: z.number().int().min(1).max(30).optional(),
    }),
    z.strictObject({ kind: z.literal('transfer'), itemId: identifier, recipient: transferRecipient,
      giftProductId: z.string().max(68).refine(id => !!reference(id)).optional() }),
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
