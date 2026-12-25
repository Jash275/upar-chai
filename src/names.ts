import type { DeathCause, LessonId } from './sim/events';
import type { ZoneId } from './sim/tuning';

/** The one place to rename the game. */
export const GAME_NAME = { latin: 'UPAR CHAI', hindi: 'ऊपर चाय' };

export const ZONE_NAMES: Record<ZoneId, { latin: string; hindi: string }> = {
  gully: { latin: 'Gully', hindi: 'गली' },
  chawl: { latin: 'Chawl', hindi: 'चाल' },
  rooftops: { latin: 'Rooftops', hindi: 'छत' },
  construction: { latin: 'Under construction', hindi: 'काम चालू है' },
  monsoon: { latin: 'Monsoon', hindi: 'बारिश' },
  patang: { latin: 'Patang sky', hindi: 'पतंग' },
  orbit: { latin: 'Orbit', hindi: 'अंतरिक्ष' },
};

/** Looks only. The first is free, the rest cost biscuits. Art: glass_back_<id> and glass_front_<id>. */
export const GLASSES = [
  { id: 'cutting', name: 'Cutting glass', cost: 0 },
  { id: 'steel', name: 'Steel tumbler', cost: 150 },
  { id: 'kulhad', name: 'Kulhad', cost: 300 },
  { id: 'copper', name: 'Taambe ka cup', cost: 500 },
  { id: 'enamel', name: 'Enamel mug', cost: 800 },
  { id: 'thermos', name: 'Thermos ka dhakkan', cost: 1200 },
] as const;
export type GlassId = (typeof GLASSES)[number]['id'];

export const CAUSE_TEXT: Record<DeathCause, string> = {
  fall: 'Pair phisla, chai giri',
  makkhi: 'Makkhi ne giraya',
  kabootar: 'Kabootar ne giraya',
  kauwa: 'Kauwa ne giraya',
  patang: 'Manjhe ne kaata',
  wire: 'Bijli ka jhatka',
  storm: 'Bijli giri upar se',
};

/** First-run prompts, in the words of the device in hand. */
export function lessonText(id: LessonId): string {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  switch (id) {
    case 'move':
      return touch ? 'Screen ke left ya right\ndaba ke chalo' : 'Arrow keys ya A, D se chalo';
    case 'wrap':
      return 'Kinare se bahar jao,\ndoosri taraf se aao';
    case 'cooker':
      return 'Cooker par utro,\nseeti bajegi!';
    case 'shoot':
      return touch ? 'Boond dabao,\nmakkhi girao' : 'Space dabao,\nmakkhi girao';
    case 'stomp':
      return 'Kabootar ke upar kudo';
  }
}
