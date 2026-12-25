import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const WORDS = ['upar', 'chai', 'biscuit', 'makkhi', 'kabootar', 'kauwa', 'patang', 'chajja', 'dori', 'patra', 'chhatri', 'adrak', 'tapri', 'gully', 'chawl', 'aaj', 'dost', 'kaam'];
const BAD = new RegExp(`[\\u0900-\\u097F]|(?<![a-z])(${WORDS.join('|')})s?(?![a-z])`, 'i');
/** Splits camelCase, so a word inside a name counts too. */
const find = (line: string) => BAD.test(line.replace(/([a-z])([A-Z])/g, '$1 $2'));

it('everything is in English', () => {
  for (const line of ['Aaj ki', 'cuttingChai', 'chai_glass', 'biscuits', '\u0915']) expect(find(line), line).toBe(true);
  expect(find('a chain, a doric column, chair')).toBe(false);

  // New files count before they are committed. The lock file only lists other people's packages, one of them named chai.
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n');
  const text = files.filter((f) => f && f !== 'tests/english.test.ts' && f !== 'package-lock.json' && !/\.(png|gif|webp|task|wasm)$/.test(f));
  expect(text.length).toBeGreaterThan(100);
  const left = text.flatMap((f) => [f, ...readFileSync(f, 'utf8').split('\n')].flatMap((line, i) => (find(line) ? [`${f}:${i} ${line.trim().slice(0, 100)}`] : [])));
  expect(left).toEqual([]);
});
