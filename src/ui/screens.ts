import kabootar from '../../art/game/kabootar.svg';
import kauwa from '../../art/game/kauwa_warn.svg';
import makkhi from '../../art/game/makkhi_0.svg';
import patang from '../../art/game/patang.svg';
import storm from '../../art/game/storm.svg';
import wire from '../../art/game/wire.svg';
import spill from '../../art/ui/spill.svg';
import { CAUSE_TEXT, ZONE_NAMES } from '../names';
import { GOALS, type Save } from '../save/save';
import type { Phase } from '../session';
import { ZONES } from '../sim/tuning';
import type { World } from '../sim/world';

const el = (id: string) => document.getElementById(id)!;
const CARD_DELAY = 500;
const CULPRIT = { makkhi, kabootar, kauwa, patang, storm, wire };
const SHOW_STREAK_FROM = 3;

const goalRows = (save: Save) =>
  GOALS.map(({ id, text, target }) => {
    const n = Math.min(save.goals[id], target);
    return `<li class="${n >= target ? 'done' : ''}"><span>${text}</span><b>${n}/${target}</b><i style="--part:${n / target}"></i></li>`;
  }).join('');

/** HTML above the canvas. Shows what the session and the world say, and nothing else. */
export class Screens {
  private phase?: Phase;
  private metres = -1;
  private biscuits = -1;
  private streak = -1;
  private timer = 0;

  constructor(private readonly save: Save) {}

  show(phase: Phase, world: World, record: boolean): void {
    if (world.height !== this.metres) el('metres').textContent = String((this.metres = world.height));
    if (world.biscuitCount !== this.biscuits) el('biscuits').textContent = String((this.biscuits = world.biscuitCount));
    if (world.streak !== this.streak) {
      this.streak = world.streak;
      el('streak').hidden = this.streak < SHOW_STREAK_FROM;
      el('streak').textContent = `${this.streak} lagataar`;
    }
    if (phase === this.phase) return;
    this.phase = phase;
    document.body.dataset.phase = phase;
    clearTimeout(this.timer);
    el('over').hidden = true;
    el('paused').hidden = phase !== 'paused';
    if (phase === 'paused') el('resume').focus();
    if (phase === 'over') this.timer = window.setTimeout(() => this.showCard(world, record), CARD_DELAY);
    else this.fillBoards();
  }

  get cardUp(): boolean {
    return !el('over').hidden;
  }

  private fillBoards(): void {
    el('goals-side').innerHTML = goalRows(this.save);
    el('best-title').textContent = this.save.best ? `Best ${this.save.best} m` : '';
  }

  private showCard(world: World, record: boolean): void {
    const cause = world.over!;
    el('card-cause').textContent = CAUSE_TEXT[cause];
    (el('card-art') as HTMLImageElement).src = spill;
    const culprit = el('card-culprit') as HTMLImageElement;
    culprit.hidden = cause === 'fall';
    if (cause !== 'fall') culprit.src = CULPRIT[cause];
    el('card-height').textContent = String(world.height);
    el('card-best').textContent = `${this.save.best} m`;
    el('card-best-name').textContent = record ? 'Naya best!' : 'Best';
    el('card-zone').textContent = ZONE_NAMES[ZONES[world.zone].id].latin;
    el('card-biscuits').textContent = String(world.biscuitCount);
    el('card-goals').innerHTML = goalRows(this.save);
    this.fillBoards();
    el('over').hidden = false;
    el('again').focus({ preventScroll: true });
  }
}
