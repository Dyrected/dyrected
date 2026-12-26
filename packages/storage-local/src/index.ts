import { StorageAdapter, FileData } from '@dyrected/core';
import fs from 'fs-extra';
import path from 'path';

export interface LocalStorageConfig {
  uploadDir: string;
  staticUrlPrefix: string;
}

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private config: LocalStorageConfig) {
    fs.ensureDirSync(this.config.uploadDir);
  }

  /**
   * Turns a stored name into a path inside `uploadDir`. Names arrive from public
   * URLs, so this returns `null` for anything that would reach outside it.
   */
  private pathInUploadDir(...segments: string[]): string | null {
    const root = path.resolve(this.config.uploadDir);
    const target = path.resolve(path.join(root, ...segments));
    const fromRoot = path.relative(root, target);
    const escapes = fromRoot === '..' || fromRoot.startsWith(`..${path.sep}`) || path.isAbsolute(fromRoot);
    return fromRoot === '' || escapes ? null : target;
  }

  async upload(args: { filename: string; buffer: Uint8Array; mimeType: string; prefix?: string }): Promise<FileData> {
    const relativeFolder = args.prefix || '';
    const filePath = this.pathInUploadDir(relativeFolder, args.filename);
    if (!filePath) {
      throw new Error(`Cannot upload "${args.filename}": the file would be written outside the upload folder.`);
    }
    await fs.ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, args.buffer);

    const relativePath = path.join(relativeFolder, args.filename);

    return {
      filename: relativePath,
      filesize: args.buffer.length,
      mimeType: args.mimeType,
      url: this.getURL({ filename: relativePath })
    };
  }

  async delete(args: { filename: string }): Promise<void> {
    const filePath = this.pathInUploadDir(args.filename);
    if (filePath && (await fs.pathExists(filePath))) {
      await fs.remove(filePath);
    }
  }

  getURL(args: { filename: string }): string {
    // Normalize path for URL (replace backslashes if on Windows)
    const urlPath = args.filename.replace(/\\/g, '/');
    return `${this.config.staticUrlPrefix}/${urlPath}`;
  }

  async resolve(args: { filename: string }): Promise<{ buffer: Uint8Array; mimeType: string } | null> {
    const filePath = this.pathInUploadDir(args.filename);
    if (!filePath || !(await fs.pathExists(filePath))) return null;

    const buffer = await fs.readFile(filePath);
    // Basic mime type detection based on extension
    const ext = path.extname(args.filename).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4',
      '.pdf': 'application/pdf',
    };
    const mimeType = mimeTypes[ext] || 'application/octet-stream';

    return { buffer, mimeType };
  }
}

export const localStorage = (config: LocalStorageConfig) => new LocalStorageAdapter(config);
