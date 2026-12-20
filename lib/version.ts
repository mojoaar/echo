import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function getVersion(): string {
  const cwd = process.cwd();
  if (cachedVersion?.cwd === cwd) return cachedVersion.version;
  const version = readVersion();
  if (version !== '0.0.0') cachedVersion = { cwd, version };
  return version;
}

let cachedVersion: { cwd: string; version: string } | null = null;

function readVersion(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(join(process.cwd(), 'package.json'), 'utf8'),
    ) as { version?: string };
    if (pkg.version) return pkg.version;
  } catch {}
  return '0.0.0';
}