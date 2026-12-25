import { describe, expect, it } from 'vitest';
import { leanToMove } from '../src/input/tilt';
import { challengeLink, dailySeed, dayInIndia, readChallenge, untilNextDay } from '../src/modes';
import { collect, countEvent, firstGoals, goalAt } from '../src/save/goals';
import { emptySave, finishRun, parseSave, wearGlass } from '../src/save/save';
import { World } from '../src/sim/world';

describe('save', () => {
  it('old bug 11: progress survives storage, and bad storage never crashes', () => {
    const full = { ...emptySave(), best: 214, biscuits: 90, owned: ['cutting', 'steel'] as const, glass: 'steel' as const };
    expect(parseSave(JSON.stringify(full))).toEqual(full);
    for (const bad of [null, '', '{', '[]', '7', '{"version":9,"best":5}', '{"version":1,"best":"x","goals":null}', '{"version":1,"best":-3,"goals":[1,2],"settings":7,"daily":0}']) {
      expect(parseSave(bad)).toEqual(emptySave());
    }
  });

  it('rejects values nobody could have saved', () => {
    const s = parseSave('{"version":1,"glass":"thermos","owned":["gold"],"goals":[null,{"index":-4,"n":"x"},{"index":2}],"settings":{"music":9,"control":"mind"}}');
    expect(s.glass).toBe('cutting');
    expect(s.owned).toEqual(['cutting']);
    expect(s.goals).toEqual([{ index: 0, n: 0 }, { index: 0, n: 0 }, { index: 2, n: 0 }]);
    expect(s.settings).toEqual(emptySave().settings);
  });

  it('keeps head-control and daily bests apart', () => {
    const save = emptySave();
    const w = new World(1);
    w.topY = 5000;
    expect(finishRun(save, w).record).toBe(true);
    w.topY = 2000;
    expect(finishRun(save, w, { head: true, day: '2026-01-01' })).toMatchObject({ record: true, best: 200 });
    expect(save).toMatchObject({ best: 500, headBest: 200, daily: { day: '2026-01-01', best: 0, headBest: 200 } });
    finishRun(save, w, { day: '2026-01-02' });
    expect(save.daily).toEqual({ day: '2026-01-02', best: 200, headBest: 0 });
  });

  it('sells a glass once, and only for enough biscuits', () => {
    const save = emptySave();
    expect(wearGlass(save, 'steel')).toBe(false);
    save.biscuits = 200;
    expect(wearGlass(save, 'steel')).toBe(true);
    wearGlass(save, 'cutting');
    wearGlass(save, 'steel');
    expect(save).toMatchObject({ biscuits: 50, glass: 'steel' });
  });
});

describe('goals', () => {
  it('counts over runs, pays once, and brings the next goal', () => {
    const goals = firstGoals();
    const w = new World(1);
    for (let i = 0; i < 5; i++) countEvent(goals, { type: 'stomped', enemy: 'makkhi', x: 0, y: 0 }, w);
    expect(goals[0].n).toBe(goalAt(0).target);
    expect(collect(goals)).toBe(goalAt(0).reward);
    expect(goals.map((g) => g.index)).toEqual([3, 1, 2]);
    expect(collect(goals)).toBe(0);
  });

  it('never runs out', () => {
    expect(goalAt(18).target).toBe(goalAt(0).target * 2);
    expect(goalAt(500).text).not.toContain('undefined');
  });
});

describe('modes', () => {
  it('changes the daily tower at midnight in India', () => {
    expect(dayInIndia(Date.UTC(2026, 11, 24, 18, 29))).toBe('2026-12-24');
    expect(dayInIndia(Date.UTC(2026, 11, 24, 18, 30))).toBe('2026-12-25');
    expect(dailySeed('2026-12-25')).toBe(20261225);
    expect(untilNextDay(Date.UTC(2026, 11, 24, 18, 29))).toBe(60_000);
    expect(untilNextDay(Date.UTC(2026, 11, 24, 18, 30))).toBe(24 * 3600_000);
  });

  it('accepts only clean challenge links, and clamps them', () => {
    expect(readChallenge('?seed=42&beat=1234')).toEqual({ seed: 42, beat: 1234 });
    expect(readChallenge('?seed=9999999999&beat=9999999999')).toEqual({ seed: 4294967295, beat: 99999 });
    expect(readChallenge('?seed=1&beat=0')?.beat).toBe(1);
    for (const bad of ['', '?seed=1', '?beat=5', '?seed=-1&beat=5', '?seed=1e9&beat=5', '?seed=<b>&beat=5', '?seed=1&beat=NaN']) expect(readChallenge(bad)).toBeNull();
    expect(readChallenge(new URL(challengeLink('https://x.test/a/?old=1#z', { seed: 7, beat: 90 })).search)).toEqual({ seed: 7, beat: 90 });
  });
});

it('tilt has a still zone, then grows to full', () => {
  expect(leanToMove(2)).toBeCloseTo(0);
  expect(leanToMove(-30)).toBe(-1);
  expect(leanToMove(11.5)).toBeCloseTo(0.5);
});
