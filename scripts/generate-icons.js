// One-off icon generator. Run with: `node scripts/generate-icons.js`
// Reads web/public/icons/{source,maskable}.svg and writes PNGs next to them.
// sharp is a devDependency — after generation, the PNGs are committed and
// sharp isn't needed at runtime.

import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '../web/public/icons');

const jobs = [
  { src: 'source.svg',   out: 'icon-192.png',           size: 192 },
  { src: 'source.svg',   out: 'icon-512.png',           size: 512 },
  { src: 'source.svg',   out: 'apple-touch-180.png',    size: 180 },
  { src: 'maskable.svg', out: 'icon-maskable-512.png',  size: 512 },
  { src: 'maskable.svg', out: 'icon-maskable-192.png',  size: 192 },
];

for (const job of jobs) {
  const input = path.join(iconsDir, job.src);
  const output = path.join(iconsDir, job.out);
  await sharp(input)
    .resize(job.size, job.size, { fit: 'contain', background: '#faf8f4' })
    .png()
    .toFile(output);
  console.log(`  ✓ ${job.out}`);
}
console.log('done.');
