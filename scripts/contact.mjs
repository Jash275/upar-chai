// Every frame of an atlas on one page, for review: node scripts/contact.mjs game [prefix...]
import { readdir } from 'node:fs/promises';
import sharp from 'sharp';
const [folder = 'game', ...names] = process.argv.slice(2);
const files = (await readdir(`art/${folder}`)).filter((f) => !names.length || names.some((n) => f.startsWith(n)));
const cell = 220, cols = 7;
const parts = await Promise.all(files.map(async (f, i) => ({
  input: await sharp(`art/${folder}/${f}`, { density: 216 }).resize({ width: cell - 24, height: cell - 24, fit: 'inside', withoutEnlargement: true }).toBuffer(),
  left: (i % cols) * cell + 12, top: Math.floor(i / cols) * cell + 12,
})));
await sharp({ create: { width: cols * cell, height: Math.ceil(files.length / cols) * cell, channels: 3, background: '#E8D8B5' } }).composite(parts).png().toFile('shots/contact.png');
console.log(files.join(' '));
