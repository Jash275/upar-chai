// Joins screenshots side by side for review: node scripts/sheets.mjs
import sharp from 'sharp';

async function strip(names, height, out) {
  const row = await Promise.all(names.map((n) => sharp(`shots/${n}.png`).resize({ height }).toBuffer({ resolveWithObject: true })));
  let x = 0;
  const parts = row.map(({ data, info }) => {
    const part = { input: data, left: x, top: 0 };
    x += info.width + 12;
    return part;
  });
  await sharp({ create: { width: x, height, channels: 3, background: '#888' } }).composite(parts).png().toFile(`shots/${out}.png`);
}

// node scripts/sheets.mjs name name... joins those phone shots only
const only = process.argv.slice(2);
if (only.length) await strip(only.map((n) => (n.includes('-') ? n : `${n}-phone`)), 1100, 'strip');
else await Promise.all([
  strip(['title-phone', 'cellar-phone', 'clockwork-phone', 'over-phone'], 1100, 'phones'),
  strip(['flame2-phone', 'flame1-phone', 'pause-phone', 'sign-phone'], 1100, 'states'),
  strip(['title-small', 'cellar-small', 'over-small'], 900, 'small'),
  strip(['title-land', 'cellar-land', 'over-land'], 390, 'land'),
  strip(['title-desk', 'cellar-desk'], 600, 'desk1'),
  strip(['clockwork-desk', 'over-desk'], 600, 'desk2'),
]);
