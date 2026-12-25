import { CAUSE_TEXT, ZONE_NAMES } from '../names';
import type { Result, Save } from '../save/save';
import type { Phase, Session } from '../session';
import { ZONES } from '../sim/tuning';
import type { World } from '../sim/world';
import { flameSvg } from '../view/flame';
import { art, goalRows } from './panels';

const el = (id: string) => document.getElementById(id)!;
const CARD_DELAY = 650;
const SHOW_STREAK_FROM = 3;

/** Everything the run-over card shows that is not in the world itself. */
export interface RunEnd extends Result {
  news: string;
}

/** HTML above the canvas. Shows what the session and the world say, and nothing else. */
export class Screens {
  private phase?: Phase;
  private metres = -1;
  private fireflies = -1;
  private streak = -1;
  private left = 0;
  private timer = 0;

  constructor(private readonly save: Save) {}

  show({ phase, world, countdown }: Session, end: RunEnd | undefined, lanterns: number): void {
    if (world.height !== this.metres) el('metres').textContent = String((this.metres = world.height));
    if (world.fireflyCount !== this.fireflies) el('fireflies').textContent = String((this.fireflies = world.fireflyCount));
    if (world.streak !== this.streak) {
      this.streak = world.streak;
      el('streak').hidden = this.streak < SHOW_STREAK_FROM;
      el('streak').textContent = `${this.streak} in a row`;
    }
    const left = phase === 'countdown' ? Math.ceil(countdown) : 0;
    if (left !== this.left) {
      this.left = left;
      el('countdown').hidden = left === 0;
      el('countdown').textContent = String(left);
    }
    if (phase === this.phase) return;
    this.phase = phase;
    document.body.dataset.phase = phase;
    clearTimeout(this.timer);
    el('over').hidden = true;
    el('paused').hidden = phase !== 'paused';
    if (phase === 'paused') el('resume').focus();
    if (phase === 'over' && end) this.timer = window.setTimeout(() => this.showCard(world, end, lanterns), CARD_DELAY);
    else this.fillBoards();
  }

  get cardUp(): boolean {
    return !el('over').hidden;
  }

  private fillBoards(): void {
    el('goals-side').innerHTML = goalRows(this.save.goals);
    const best = this.save[this.save.settings.control === 'head' ? 'headBest' : 'best'];
    el('best-title').textContent = best ? `Best ${best} m` : '';
  }

  private showCard(world: World, end: RunEnd, lanterns: number): void {
    const cause = world.over!;
    el('card-cause').textContent = CAUSE_TEXT[cause];
    el('card-art').innerHTML = flameSvg(this.save.look, 'sleep', -0.6);
    const culprit = el('card-culprit') as HTMLImageElement;
    culprit.hidden = cause === 'fall';
    if (cause !== 'fall') culprit.src = art({ moth: 'moth_0', bat: 'bat_warn' }[cause as string] ?? cause);
    el('card-height').textContent = String(world.height);
    el('card-news').hidden = !end.news;
    el('card-news').textContent = end.news;
    el('card-best').textContent = `${end.best} m`;
    el('card-best-name').textContent = end.record ? 'New best!' : 'Best';
    el('card-zone').textContent = ZONE_NAMES[ZONES[world.zone].id];
    el('card-lanterns').textContent = String(lanterns);
    el('card-fireflies').textContent = `${world.fireflyCount}${end.reward ? ` + ${end.reward}` : ''}`;
    el('card-goals').innerHTML = goalRows(end.goals);
    this.fillBoards();
    el('over').hidden = false;
    el('again').focus({ preventScroll: true });
  }
}
