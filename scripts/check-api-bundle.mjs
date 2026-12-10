// Сервер на Vercel работает из готового файла api/index.mjs, который лежит в репозитории.
// Если поменять код сервера и забыть пересобрать этот файл, сайт обновится, а сервер останется старым
// (так однажды «пропали» столы в «Зале»). Эта проверка запускается при каждой сборке и останавливает
// выкладку, если api/index.mjs не совпадает со свежей сборкой. Исправление: npm run build:vercel-api.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const committed = 'api/index.mjs';
const tmp = path.join(os.tmpdir(), `croissant-api-${process.pid}.mjs`);
const cmd =
  `npx -y esbuild@0.25 apps/api/src/vercel.ts --bundle --platform=node --format=esm --target=node20 ` +
  `--external:pg-native --outfile=${tmp} ` +
  `--banner:js="import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" --log-level=warning`;
execSync(cmd, { stdio: 'inherit' });
const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ok = fs.existsSync(committed) && hash(committed) === hash(tmp);
fs.rmSync(tmp, { force: true });
if (!ok) {
  console.error('\n✗ api/index.mjs устарел: код сервера изменён, а файл не пересобран.');
  console.error('  Выполните: npm run build:vercel-api — и закоммитьте api/index.mjs.\n');
  process.exit(1);
}
console.log('✓ api/index.mjs совпадает с кодом сервера');
