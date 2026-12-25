import { GLASSES, HOW_TO, type GlassId } from '../names';
import { goalAt, type Progress } from '../save/goals';
import { wearGlass, type Control, type Save, type Settings } from '../save/save';

const files = import.meta.glob<string>(['../../art/game/*.svg', '../../art/ui/*.svg'], { eager: true, query: '?url', import: 'default' });
/** A composed picture from art/ui if there is one, or the sprite itself. */
export const art = (name: string): string => files[`../../art/ui/${name}.svg`] ?? files[`../../art/game/${name}.svg`];
export const glassPicture = (id: GlassId): string => `<span class="glass"><img src="${art(`glass_back_${id}`)}" alt="" /><i></i><img src="${art(`glass_front_${id}`)}" alt="" /></span>`;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const goalRows = (goals: Progress[]): string =>
  goals
    .map((g) => {
      const { target, text, reward } = goalAt(g.index);
      const n = Math.min(g.n, target);
      return `<li class="${n >= target ? 'done' : ''}"><span>${text}</span><b>${n >= target ? `+${reward}` : `${n}/${target}`}</b><i style="--part:${n / target}"></i></li>`;
    })
    .join('');

export interface PanelHooks {
  /** A setting changed. Already stored in the save. */
  onSettings(changed: keyof Settings): void;
  /** Something to store: a glass was bought or put on. */
  onSave(): void;
  /** Resolves to false when the control cannot be used. */
  onControl(control: Control): Promise<boolean>;
  onCalibrate(): void;
  onTick(): void;
}

/** Glasses, goals, settings and how to play. Native dialogs: they trap focus and close on Escape. */
export class Panels {
  constructor(private readonly save: Save, private readonly hooks: PanelHooks) {
    for (const button of document.querySelectorAll<HTMLElement>('[data-open]')) {
      button.addEventListener('click', () => this.open(button.dataset.open!));
    }
    for (const d of document.querySelectorAll('dialog')) {
      d.addEventListener('click', (e) => {
        // The backdrop belongs to the dialog element itself.
        if (e.target === d || (e.target as HTMLElement).closest('[data-close]')) d.close();
      });
    }
    el('how-list').innerHTML = HOW_TO.map(
      ({ title, items }) => `<h3>${title}</h3><ul>${items.map(([id, name, line]) => `<li><img src="${art(id)}" alt="" /><p><b>${name}</b>${line}</p></li>`).join('')}</ul>`,
    ).join('');
    el('shelf-list').addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-glass]')?.dataset.glass as GlassId | undefined;
      if (!id || !wearGlass(save, id)) return;
      hooks.onSave();
      this.fillShelf();
      el('shelf-list').querySelector<HTMLElement>(`[data-glass="${id}"]`)?.focus();
    });
    this.bindSettings();
  }

  static get anyOpen(): boolean {
    return document.querySelector('dialog[open]') !== null;
  }

  open(id: string): void {
    if (id === 'shelf') this.fillShelf();
    if (id === 'tasks') el('tasks-list').innerHTML = goalRows(this.save.goals);
    const dialog = el<HTMLDialogElement>(id);
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  private fillShelf(): void {
    const { save } = this;
    el('shelf-biscuits').textContent = String(save.biscuits);
    el('shelf-list').innerHTML = GLASSES.map(({ id, name, cost }) => {
      const owned = save.owned.includes(id);
      const state = save.glass === id ? 'Haath mein' : owned ? 'Uthao' : `${cost} biscuit`;
      return `<li><button data-glass="${id}" ${!owned && save.biscuits < cost ? 'aria-disabled="true"' : ''} aria-pressed="${save.glass === id}">${glassPicture(id)}<b>${name}</b><span>${state}</span></button></li>`;
    }).join('');
  }

  /** Shows stored values, also after the M key or a refused permission changed them. */
  syncSettings(): void {
    const { settings } = this.save;
    for (const input of el('settings').querySelectorAll('input')) {
      const key = input.name as keyof Settings;
      if (input.type === 'range') input.value = String(Math.round((settings[key] as number) * 100));
      else if (input.type === 'radio') input.checked = settings.control === input.value;
      else input.checked = settings[key] as boolean;
    }
    el('calibrate').hidden = settings.control === 'touch';
  }

  private bindSettings(): void {
    const { save, hooks } = this;
    this.syncSettings();
    el('settings').addEventListener('input', async (e) => {
      const input = e.target as HTMLInputElement;
      const key = input.name as Exclude<keyof Settings, 'control'>;
      if (input.type === 'radio') {
        const wanted = input.value as Control;
        save.settings.control = (await hooks.onControl(wanted)) ? wanted : 'touch';
        this.syncSettings();
        return hooks.onSettings('control');
      }
      if (key === 'music' || key === 'effects') save.settings[key] = Number(input.value) / 100;
      else save.settings[key] = input.checked;
      hooks.onSettings(key);
    });
    el('settings').addEventListener('change', (e) => (e.target as HTMLInputElement).type === 'range' && hooks.onTick());
    el('calibrate').addEventListener('click', () => hooks.onCalibrate());
  }
}
