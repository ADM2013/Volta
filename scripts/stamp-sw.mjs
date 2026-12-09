// Atualiza a lista de arquivos e a versão do cache no service worker.
// Rode antes de publicar (a Vercel executa automaticamente via "npm run build").
// A versão é um hash do conteúdo: qualquer mudança em qualquer arquivo gera um cache novo.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public', import.meta.url));
const SKIP = new Set(['sw.js', 'fonts/OFL.txt']);

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) out.push(...(await walk(full)));
    else out.push(relative(ROOT, full).split(sep).join('/'));
  }
  return out;
}

export async function stamp({ write = true } = {}) {
  const files = (await walk(ROOT)).filter((f) => !SKIP.has(f) && !f.endsWith('.svg') || f === 'icons/icon.svg').sort();
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(await readFile(join(ROOT, f)));
  const version = `volta-${hash.digest('hex').slice(0, 10)}`;
  const assets = ['./', ...files.map((f) => `./${f}`)];
  const swPath = join(ROOT, 'sw.js');
  const sw = await readFile(swPath, 'utf8');
  const next = sw
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
    .replace(/const ASSETS = \[[\s\S]*?\];/, `const ASSETS = [\n${assets.map((a) => `  '${a}',`).join('\n')}\n];`);
  if (write && next !== sw) await writeFile(swPath, next);
  return { version, assets, changed: next !== sw };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version, assets, changed } = await stamp();
  console.log(`${changed ? 'Atualizado' : 'Sem mudanças'}: ${version} (${assets.length} arquivos no cache offline)`);
}
