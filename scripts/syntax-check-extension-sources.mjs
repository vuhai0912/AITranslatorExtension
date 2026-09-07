// Parses every extension JS file and the manifest so syntax errors are caught
// without loading the extension in Chrome. Run: pnpm run check (or node scripts/...).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('../translator-extension/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.js')) out.push(full);
  }
  return out;
}

let failed = false;
for (const file of walk(ROOT)) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    failed = true;
    console.error(`SYNTAX ERROR ${file}\n${error.stderr}`);
  }
}
try {
  JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
} catch (error) {
  failed = true;
  console.error(`manifest.json invalid: ${error.message}`);
}
if (failed) process.exit(1);
console.log('extension sources OK');
