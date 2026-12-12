// These fictional usernames are fixed. A recipient need not be a switchable session.
export const recipientNames = { max: 'Max', ola: 'Ola', maja: 'Maja', kuba: 'Kuba' } as const;
export type Recipient = keyof typeof recipientNames;

export function isRecipient(value: unknown): value is Recipient {
  return typeof value === 'string' && Object.hasOwn(recipientNames, value);
}

export function findRecipient(username: string): Recipient | undefined {
  const raw = username.trim();
  if (!/^@?[a-zA-Z]+$/.test(raw)) return;
  const id = raw.replace(/^@/, '').toLowerCase();
  return isRecipient(id) ? id : undefined;
}
