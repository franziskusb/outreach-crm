import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolve a client-supplied relative path to a file strictly inside `root` with the given extension.
 * Returns null for traversal attempts, symlinks out of root, wrong extensions and missing files.
 */
export function resolveInside(root: string, relative: string, ext: string): string | null {
  if (!relative || relative.includes('\0') || path.isAbsolute(relative)) return null;
  const base = fs.existsSync(root) ? fs.realpathSync(root) : path.resolve(root);
  const candidate = path.resolve(base, relative);
  if (!candidate.startsWith(base + path.sep) || path.extname(candidate) !== ext) return null;
  if (!fs.existsSync(candidate)) return null;
  const real = fs.realpathSync(candidate);
  if (!real.startsWith(base + path.sep) || !fs.statSync(real).isFile()) return null;
  return real;
}

export function audioUrl(relativePath: string): string {
  return `/api/audio/${relativePath.split('/').map(encodeURIComponent).join('/')}`;
}
