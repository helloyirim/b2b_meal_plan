import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

export const ALLOWLIST = Object.freeze([
  'index.html',
  'css/admin-activity-logs.css',
  'css/management-goals.css',
  'js/admin-activity-logs.js',
  'js/admin-management-goals.js',
  'js/admin-sales-settings.js',
  'js/admin-users.js',
  'js/api.js',
  'js/app.js',
  'js/auth.js',
  'js/common.js',
  'js/delivery-calendar.js',
  'js/image.js',
  'js/management-goals.js',
  'js/meal-history.js',
  'js/meal-library.js',
  'js/meal-planner.js',
  'js/menu-permissions.js',
  'js/navigation.js',
  'js/pdf.js',
  'js/sales-channel-daily.js',
  'js/sales-channels.js',
  'js/sales-daily-common.js',
  'js/sales-product-daily.js',
  'js/sales-products.js',
  'js/sales-report.js',
]);

function readOption(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}

async function listFiles(root, prefix = '') {
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = path.posix.join(prefix.replaceAll('\\', '/'), entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(root, relative));
    else if (entry.isFile()) files.push(relative);
    else throw new Error(`Unsupported output entry: ${relative}`);
  }
  return files.sort();
}

const sourceRoot = path.resolve(readOption('--source', process.cwd()));
const outputRoot = path.resolve(readOption('--output', path.join(sourceRoot, 'pages-dist')));
const relativeOutput = path.relative(sourceRoot, outputRoot);

if (!relativeOutput || relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
  throw new Error('Output directory must be inside the source root.');
}
if (ALLOWLIST.some((file) => file === relativeOutput.replaceAll('\\', '/') || file.startsWith(`${relativeOutput.replaceAll('\\', '/')}/`))) {
  throw new Error('Output directory overlaps an allowed source file.');
}

for (const relative of ALLOWLIST) {
  const source = path.join(sourceRoot, ...relative.split('/'));
  if (!(await stat(source)).isFile()) throw new Error(`Allowed source is not a file: ${relative}`);
}

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

for (const relative of ALLOWLIST) {
  const source = path.join(sourceRoot, ...relative.split('/'));
  const destination = path.join(outputRoot, ...relative.split('/'));
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, await readFile(source));
}

const actual = await listFiles(outputRoot);
const expected = [...ALLOWLIST].sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  throw new Error(`Unexpected output file set: ${JSON.stringify(actual)}`);
}

console.log(`Cloudflare Pages output created: ${outputRoot}`);
console.log(`Files: ${actual.length}`);
