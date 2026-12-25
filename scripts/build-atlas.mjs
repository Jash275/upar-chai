// SVG art -> one atlas per folder. Art is drawn in the Gully inks so files look right when opened.
// Here each ink becomes an index colour, and the palette shader turns those into the zone's inks.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const INDEX = {
  '#F3E4C3': '#FFFFFF', // paper
  '#1E1A2B': '#000000', // ink
  '#D8412F': '#FF0000', // danger
  '#EFA72B': '#00FF00', // warm
  '#1F7A74': '#0000FF', // cool
  '#B47C2B': '#00B800', // rust: warm printed over 28% ink
  '#E8D8B5': '#E8F2E8', // tint 1: 91% paper, 4% warm, 5% ink
  '#DAC69F': '#D0E6D0', // tint 2: 82% paper, 8% warm, 10% ink
  '#E2DCBD': '#EBEBFF', // sky tint 1: 92% paper, 8% cool
  '#CDD1B5': '#D1D1FF', // sky tint 2: 82% paper, 18% cool
  '#F1BF68': '#66FF66', // glow: 40% paper, 60% warm, for moon and stars
};
const PAD = 2;
const WIDTH = 2048;
const scales = JSON.parse(await readFile('art/atlases.json', 'utf8'));
await mkdir('public/art', { recursive: true });

async function build([folder, scale]) {
  const files = (await readdir(`art/${folder}`)).filter((f) => f.endsWith('.svg')).sort();
  const images = await Promise.all(files.map(async (file) => {
    const svg = (await readFile(`art/${folder}/${file}`, 'utf8')).replace(/#[0-9a-f]{6}\b/gi, (hex) => {
      const index = INDEX[hex.toUpperCase()];
      if (!index) throw new Error(`${folder}/${file}: ${hex} is not one of the inks`);
      return index;
    });
    const { data, info } = await sharp(Buffer.from(svg), { density: 72 * scale }).png().toBuffer({ resolveWithObject: true });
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
    .webp({ lossless: true, exact: true, effort: 6 })
    .toFile(`public/art/${folder}.webp`);
  const frames = Object.fromEntries(images.map((im) => [im.name, { frame: { x: im.left, y: im.top, w: im.w, h: im.h } }]));
  await writeFile(`public/art/${folder}.json`, JSON.stringify({ frames, meta: { scale } }));
  console.log(`${folder}: ${images.length} frames, ${right}x${height}, ${(info.size / 1024).toFixed(1)} KB`);
}

await Promise.all(Object.entries(scales).map(build));
