import type { ServerClient } from "@dyrected/core";
import type { FileUpload, FormField } from "../shared/types.js";

/** The first bytes of the file types people most often send, so a file cannot claim to be something it is not. */
const SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  "application/pdf": (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]),
  "image/png": (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]),
  "image/jpeg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  "image/gif": (b) => startsWith(b, [0x47, 0x49, 0x46, 0x38]),
  "image/webp": (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b.subarray(8), [0x57, 0x45, 0x42, 0x50]),
  "application/zip": (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]),
};

const startsWith = (bytes: Uint8Array, prefix: number[]) => prefix.every((value, index) => bytes[index] === value);

/** Decodes a base64 string to bytes. */
export function decodeBase64(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** True unless the file is a type we know the signature of and its bytes do not match. */
export function matchesDeclaredType(file: FileUpload, bytes: Uint8Array): boolean {
  const check = SIGNATURES[file.type.toLowerCase()];
  return check ? check(bytes) : true;
}

export class FileRejected extends Error {}

/**
 * Moves a submission's attached files into the media library and swaps each answer for the ids of the documents made.
 * Runs only after the answers and the spam checks have passed. If one file fails, the ones already stored are removed.
 */
export async function storeSubmissionFiles(args: {
  server: ServerClient;
  collection: string;
  formName: string;
  fields: readonly FormField[];
  values: Record<string, unknown>;
  log: (message: string, error?: unknown) => void;
}): Promise<Record<string, unknown>> {
  const { server, collection, fields, values } = args;
  const result = { ...values };
  const made: string[] = [];
  try {
    for (const field of fields) {
      if (field.type !== "file" || !Array.isArray(values[field.name])) continue;
      const ids: string[] = [];
      for (const upload of values[field.name] as FileUpload[]) {
        const bytes = decodeBase64(upload.data);
        if (!matchesDeclaredType(upload, bytes)) throw new FileRejected(`${upload.name} is not the type of file it says it is.`);
        const file = new File([bytes], upload.name, { type: upload.type });
        const doc = await server.collection(collection).upload(file, { alt: `${args.formName}: ${field.label}` });
        made.push(doc.id);
        ids.push(doc.id);
      }
      result[field.name] = ids;
    }
    return result;
  } catch (error) {
    for (const id of made) {
      await server.collection(collection).delete(id, { permanent: true }).catch((cleanup) => args.log(`Could not remove the file ${id} after a failed submission.`, cleanup));
    }
    throw error;
  }
}
