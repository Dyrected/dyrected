import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageAdapter } from './index';

describe('LocalStorageAdapter', () => {
  let root: string;
  let storage: LocalStorageAdapter;
  const buffer = new TextEncoder().encode('hello');

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'dyrected-storage-'));
    await fs.writeFile(path.join(root, '.env'), 'SECRET=1');
    storage = new LocalStorageAdapter({ uploadDir: path.join(root, 'uploads'), staticUrlPrefix: '/media' });
  });

  afterEach(() => fs.remove(root));

  it('uploads, reads and deletes a file in a project folder', async () => {
    const saved = await storage.upload({ filename: 'a.png', buffer, mimeType: 'image/png', prefix: 'default' });
    expect(saved.filename).toBe(path.join('default', 'a.png'));
    expect((await storage.resolve({ filename: saved.filename }))?.mimeType).toBe('image/png');
    await storage.delete({ filename: saved.filename });
    expect(await storage.resolve({ filename: saved.filename })).toBeNull();
  });

  it('allows names that only start with two dots', async () => {
    await storage.upload({ filename: '..notes.txt', buffer, mimeType: 'text/plain' });
    expect(await storage.resolve({ filename: '..notes.txt' })).not.toBeNull();
  });

  it.each(['../.env', 'default/../../.env', '../uploads/../.env', '..', '', '.'])(
    'does not read "%s"',
    async (filename) => {
      expect(await storage.resolve({ filename })).toBeNull();
    },
  );

  it.each([
    ['a null byte', 'a\0b'],
    ['an over-long name', 'a'.repeat(300)],
  ])('finds nothing for %s instead of failing', async (_case, filename) => {
    expect(await storage.resolve({ filename })).toBeNull();
    await expect(storage.delete({ filename })).resolves.toBeUndefined();
  });

  it('neither reads nor deletes a folder', async () => {
    await storage.upload({ filename: 'a.png', buffer, mimeType: 'image/png', prefix: 'default' });
    expect(await storage.resolve({ filename: 'default' })).toBeNull();
    await storage.delete({ filename: 'default' });
    expect(await storage.resolve({ filename: 'default/a.png' })).not.toBeNull();
  });

  it('does not delete outside the upload folder', async () => {
    await storage.delete({ filename: '../.env' });
    await storage.delete({ filename: '..' });
    expect(await fs.pathExists(path.join(root, '.env'))).toBe(true);
    expect(await fs.pathExists(path.join(root, 'uploads'))).toBe(true);
  });

  it.each([
    { filename: '../escaped.txt' },
    { filename: 'escaped.txt', prefix: '..' },
  ])('refuses to write outside the upload folder (%o)', async (args) => {
    await expect(storage.upload({ ...args, buffer, mimeType: 'text/plain' })).rejects.toThrow('outside the upload folder');
    expect(await fs.pathExists(path.join(root, 'escaped.txt'))).toBe(false);
  });
});
