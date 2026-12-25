import type { DeathCause, LessonId } from './sim/events';
import type { ZoneId } from './sim/tuning';

/** The one place to rename the game. */
export const GAME_NAME = 'GLIMB';

export const ZONE_NAMES: Record<ZoneId, string> = {
  cellar: 'The Cellar', library: 'The Library', clockwork: 'The Clockwork', belfry: 'The Belfry', storm: 'The Storm', aurora: 'The Aurora', stars: 'The Stars',
};

/** Looks only. The first is free, the rest cost fireflies. Drawn in view/flame.ts. */
export const LOOKS = [
  { id: 'ember', name: 'Ember', cost: 0 },
  { id: 'blue', name: 'Blue Flame', cost: 150 },
  { id: 'copper', name: 'Copper Green', cost: 300 },
  { id: 'match', name: 'Matchstick', cost: 500 },
  { id: 'candle', name: 'Candle', cost: 800 },
  { id: 'sparkler', name: 'Sparkler', cost: 1200 },
] as const;
export type LookId = (typeof LOOKS)[number]['id'];

export const CAUSE_TEXT: Record<DeathCause, string> = {
  fall: 'You fell into the dark',
  moth: 'A moth got you',
  toad: 'A toad put you out',
  bat: 'A bat got you',
  wisp: 'The frost wisp froze you',
  pipe: 'A leaky pipe put you out',
  raincloud: 'The rain put you out',
};

/** First-run prompts, in the words of the device in hand. */
export function lessonText(id: LessonId): string {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  switch (id) {
    case 'move':
      return touch ? 'Hold left or right\nto move' : 'Arrow keys or A, D\nto move';
    case 'wrap':
      return 'Leave one side,\ncome back on the other';
    case 'bellows':
      return 'Land on\nthe bellows!';
    case 'shoot':
      return touch ? 'Tap the spark button,\nshoot the moth' : 'Press Space,\nshoot the moth';
    case 'stomp':
      return 'Jump on the toad';
  }
}

/** The "How to play" screen: picture, name, and one line each. */
export const HOW_TO: { title: string; items: [art: string, name: string, line: string][] }[] = [
  {
    title: 'Land on these',
    items: [
      ['ledge', 'Stone ledge', 'Solid. Its lantern lights up when you land.'],
      ['banner', 'Banner rope', 'It sags, but it holds.'],
      ['cracked', 'Cracked ledge', 'One bounce, then it breaks.'],
      ['cart', 'Rail cart', 'Rolls from side to side. The rail shows how far.'],
      ['chainlift', 'Chain lift', 'Goes up and down on its chains.'],
      ['smoke', 'Smoke puff', 'One bounce, then it is gone.'],
      ['bellows', 'Bellows', 'Blow you very high.'],
    ],
  },
  {
    title: 'Watch out for these',
    items: [
      ['moth_0', 'Moth', 'Flies in a small loop. Jump on it or shoot it.'],
      ['toad', 'Puddle toad', 'Sits still. Jump on it or shoot it.'],
      ['bat_warn', 'Bat', 'Squeaks, then swoops. Stay off the dashed line.'],
      ['wisp', 'Frost wisp', 'Its icy tail hurts. Shoot the wisp or go around.'],
      ['pipe', 'Leaky pipe', 'Drips first, then sprays. Pass when it is dry.'],
      ['raincloud', 'Rain cloud', 'Marks a line, then pours. Step out of the line.'],
    ],
  },
  {
    title: 'Catch these',
    items: [
      ['firefly', 'Firefly', 'Collect them to unlock new looks.'],
      ['skylantern', 'Sky lantern', 'Lifts you, then lets you down slowly.'],
      ['firework', 'Firework', 'Straight up. Nothing can stop you.'],
      ['shield', 'Glass shield', 'Blocks one hit.'],
      ['triple', 'Triple spark', 'Three sparks at once.'],
      ['oil', 'Oil drop', 'Makes your flame one size bigger.'],
    ],
  },
];
