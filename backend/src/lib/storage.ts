import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env';
import { E } from './errors';

const root = path.resolve(env.UPLOAD_DIR);
export const publicImageDir = path.join(root, 'public', 'images');
const privateDir = path.join(root, 'private');

export type Sniffed = { mime: string; ext: string };

/** Identify a file from its magic bytes. Client-supplied mimetype and filename are never trusted. */
export function sniff(buf: Buffer): Sniffed | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return { mime: 'image/png', ext: 'png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (buf.toString('ascii', 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

export function requireKind(buf: Buffer, allowed: string[]): Sniffed {
  const s = sniff(buf);
  if (!s || !allowed.includes(s.mime)) throw E.badRequest(`Unsupported file type. Allowed: ${allowed.join(', ')}`);
  return s;
}

const dirFor = (kind: 'image' | 'private') => (kind === 'image' ? publicImageDir : privateDir);

export async function saveFile(kind: 'image' | 'private', buf: Buffer, ext: string): Promise<string> {
  const key = `${randomUUID()}.${ext}`;
  await fs.mkdir(dirFor(kind), { recursive: true });
  await fs.writeFile(path.join(dirFor(kind), key), buf, { flag: 'wx' });
  return key;
}

export const removeFile = (kind: 'image' | 'private', key: string) =>
  fs.rm(path.join(dirFor(kind), path.basename(key)), { force: true }).catch(() => undefined);

export const privateFilePath = (key: string) => path.join(privateDir, path.basename(key));
export const imageUrl = (key: string) => `/uploads/images/${key}`;
