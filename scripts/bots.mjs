// Runs the bots on many seeds, spread over worker threads.
// node scripts/bots.mjs [runs=500] [start metres=0]
import { mkdtemp, rm } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SKILLS = ['careless', 'average', 'strong'];
const LIMIT = { metres: 7000, seconds: 420 };

if (!isMainThread) {
  const { play } = await import(workerData.url);
  parentPort.on('message', ([skill, seed]) => parentPort.postMessage([skill, play(skill, seed, LIMIT.metres, LIMIT.seconds, workerData.start)]));
} else {
  const { build } = await import('vite');
  const [runs = 500, start = 0] = process.argv.slice(2).map(Number);
  const dir = await mkdtemp(join(process.cwd(), 'node_modules', '.bots-'));
  try {
    await build({ configFile: false, logLevel: 'error', publicDir: false, build: { ssr: 'src/bots/trial.ts', outDir: dir, rollupOptions: { output: { entryFileNames: 'trial.mjs' } } } });
    const jobs = SKILLS.flatMap((s) => Array.from({ length: runs }, (_, i) => [s, i + 1])).reverse(); // slow ones first
    const results = Object.fromEntries(SKILLS.map((s) => [s, []]));
    const began = Date.now();
    // Leave some cores for whatever else is running.
    await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() * 0.6)) }, () => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { url: pathToFileURL(join(dir, 'trial.mjs')).href, start } });
      const next = () => { const job = jobs.shift(); if (job) worker.postMessage(job); else worker.terminate().then(done); };
      worker.on('message', ([skill, trial]) => { results[skill].push(trial); next(); });
      worker.on('error', fail);
      next();
    })));
    report(results, await import(pathToFileURL(join(dir, 'trial.mjs')).href));
    check(results);
    console.log(`\n${runs * SKILLS.length} runs in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function report(results) {
  const zones = ['gully', 'chawl', 'rooftops', 'construction', 'monsoon', 'patang', 'orbit'];
  const at = (list, q) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * q)];
  for (const [skill, runs] of Object.entries(results)) {
    const s = runs.map((r) => r.seconds), m = runs.map((r) => r.metres);
    const past = (x) => `${Math.round((100 * m.filter((v) => v >= x).length) / m.length)}%`;
    console.log(`\n${skill}: median ${at(s, 0.5).toFixed(0)} s (quarter to three quarters ${at(s, 0.25).toFixed(0)}-${at(s, 0.75).toFixed(0)}), median ${at(m, 0.5)} m, past 800 m ${past(800)}, past 3000 m ${past(3000)}, past 6000 m ${past(6000)}, median biscuits ${at(runs.map((r) => r.biscuits), 0.5)}`);
    table(runs);
  }
  console.log('\nall bots together, final blows:');
  table(Object.values(results).flat());
  console.log('\nall bots together, every hit:');
  for (const [i, zone] of zones.entries()) {
    const by = {};
    for (const r of Object.values(results).flat()) for (const [k, n] of Object.entries(r.hitsByZone[i] ?? {})) by[k] = (by[k] ?? 0) + n;
    const sum = Object.values(by).reduce((a, b) => a + b, 0);
    if (sum) console.log(`  ${zone.padEnd(13)}${String(sum).padStart(5)} hits: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round((100 * n) / sum)}%`).join(', ')}`);
  }

  function table(runs) {
    for (const [i, zone] of zones.entries()) {
      const here = runs.filter((r) => r.zone === i && r.cause !== 'alive');
      if (!here.length) continue;
      const by = {};
      for (const r of here) by[r.cause] = (by[r.cause] ?? 0) + 1;
      const foes = here.length - (by.fall ?? 0);
      const parts = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([c, n]) => (c === 'fall' ? `fall ${n}` : `${c} ${n} (${Math.round((100 * n) / foes)}%)`));
      console.log(`  ${zone.padEnd(13)}${String(here.length).padStart(4)} ended: ${parts.join(', ')}`);
    }
  }
}

/** The targets of the design. Misses are printed and fail the command. */
function check(results) {
  const mid = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
  const seconds = (s) => mid(results[s].map((r) => r.seconds));
  const deep = results.strong.filter((r) => r.metres >= 3000).length / results.strong.length;
  const goals = [
    ['careless median 20-45 s', seconds('careless') >= 20 && seconds('careless') <= 45],
    ['average median 60-120 s', seconds('average') >= 60 && seconds('average') <= 120],
    ['strong reaches 3000 m on most seeds', deep > 0.5],
  ];
  console.log('');
  for (const [name, ok] of goals) console.log(`${ok ? 'ok  ' : 'MISS'} ${name}`);
  if (goals.some(([, ok]) => !ok)) process.exitCode = 1;
}
