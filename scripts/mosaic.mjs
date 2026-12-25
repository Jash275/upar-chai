// Review sheet: node scripts/mosaic.mjs out.png width cols shot[@left,top,width,height]...
import sharp from 'sharp';
const [out, w, cols, ...items] = process.argv.slice(2);
const tiles = await Promise.all(items.map(async (item) => {
  const [name, crop] = item.split('@');
  let im = sharp(`shots/${name}.png`);
  if (crop) { const [left, top, width, height] = crop.split(',').map(Number); im = im.extract({ left, top, width, height }); }
  return im.resize({ width: +w }).toBuffer({ resolveWithObject: true });
}));
const h = Math.max(...tiles.map((t) => t.info.height)) + 10;
const parts = tiles.map((t, i) => ({ input: t.data, left: (i % cols) * (+w + 10), top: Math.floor(i / cols) * h }));
await sharp({ create: { width: cols * (+w + 10), height: Math.ceil(tiles.length / cols) * h, channels: 3, background: '#888' } }).composite(parts).png().toFile(`shots/${out}`);
