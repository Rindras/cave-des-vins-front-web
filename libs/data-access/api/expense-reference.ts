/**
 * The backend has no protection against a repeated expense, so the application's own identifier
 * travels at the end of the notes, the only free field. It is removed before notes are displayed.
 */
const REFERENCE = /\s*\[ref:([\da-f-]{36})\]\s*$/;

export function withReference(notes: unknown, id: string): string {
  return [typeof notes === 'string' ? notes.trim() : '', `[ref:${id}]`].filter(Boolean).join('\n');
}

export function referenceIn(notes: unknown): string | undefined {
  return typeof notes === 'string' ? REFERENCE.exec(notes)?.[1] : undefined;
}

export function withoutReference(notes: unknown): string | undefined {
  return typeof notes === 'string' ? notes.replace(REFERENCE, '') || undefined : undefined;
}

/** Given on the device, until the server assigns its own number. */
export const isLocalId = (id: string): boolean => /^[\da-f-]{36}$/.test(id);
