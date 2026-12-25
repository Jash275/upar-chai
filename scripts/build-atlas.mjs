// SVG art -> one atlas per folder.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const PAD = 2;
const WIDTH = 2048;
const scales = JSON.parse(await readFile('art/atlases.json', 'utf8'));
await mkdir('public/art', { recursive: true });

async function build([folder, scale]) {
  const files = (await readdir(`art/${folder}`)).filter((f) => f.endsWith('.svg')).sort();
  const images = await Promise.all(files.map(async (file) => {
    const svg = await readFile(`art/${folder}/${file}`);
    const { data, info } = await sharp(svg, { density: 72 * scale }).png().toBuffer({ resolveWithObject: true });
    return { name: file.slice(0, -4), input: data, w: info.width, h: info.height };
  }));

  // Shelf packing, tallest first.
  images.sort((a, b) => b.h - a.h || a.name.localeCompare(b.name));
  let x = PAD, y = PAD, shelf = 0, right = 0;
  for (const im of images) {
    if (x + im.w + PAD > WIDTH) { x = PAD; y += shelf + PAD; shelf = 0; }
    im.left = x; im.top = y;
    x += im.w + PAD; shelf = Math.max(shelf, im.h); right = Math.max(right, x);
  }
  const height = y + shelf + PAD;
  const info = await sharp({ create: { width: right, height, channels: 4, background: '#0000' } })
    .composite(images.map(({ input, left, top }) => ({ input, left, top })))
    .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(`public/art/${folder}.webp`);
  const frames = Object.fromEntries(images.map((im) => [im.name, { frame: { x: im.left, y: im.top, w: im.w, h: im.h } }]));
  await writeFile(`public/art/${folder}.json`, JSON.stringify({ frames, meta: { scale } }));
  console.log(`${folder}: ${images.length} frames, ${right}x${height}, ${(info.size / 1024).toFixed(1)} KB`);
}

await Promise.all(Object.entries(scales).map(build));
