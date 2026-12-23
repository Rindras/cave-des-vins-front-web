/** Kinds of bills and receipts the application accepts, by file extension. */
const DOCUMENT_TYPES: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};
export const ACCEPTED_DOCUMENTS = Object.values(DOCUMENT_TYPES).join();

/** The backend takes 10 MB for the whole request, which also holds a few lines around the file. */
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024 - 4096;

export function extensionOf(fileName: string): string {
  return fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
}

export function documentType(fileName: string): string {
  return DOCUMENT_TYPES[extensionOf(fileName)] ?? 'application/octet-stream';
}

/** The backend only keeps the extension of the name, so it is taken from the actual type. */
export function documentName({ type }: Blob): string {
  const [extension] = Object.entries(DOCUMENT_TYPES).find(([, known]) => known === type) ?? [];
  return extension ? `document.${extension}` : '';
}

/** Why a file cannot be sent, or an empty text. */
export function documentProblem(file: Blob): string {
  if (!documentName(file)) {
    return $localize`Choose a photo (JPG, PNG, WebP) or a PDF.`;
  }
  if (file.size === 0) {
    return $localize`This file is empty.`;
  }
  return file.size > MAX_DOCUMENT_BYTES ? $localize`This file is too large: the maximum is 10 MB.` : '';
}

/** Address of a document the backend keeps itself, as opposed to a link to another site. */
export const isStoredDocument = (value: unknown): value is string =>
  typeof value === 'string' && /^\/api\/v1\/files\/[^?#]+$/.test(value) && !value.includes('..');
