import { cpSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'android', 'app', 'src', 'main', 'assets');

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

for (const item of ['index.html', 'manifest.webmanifest', 'assets', 'data']) {
  cpSync(path.join(root, item), path.join(target, item), { recursive: true });
}

console.log(`Android assets synced to ${target}`);
