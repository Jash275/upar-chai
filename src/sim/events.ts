import type { EnemyKind } from './enemies';
import type { PickupKind } from './pickups';
import type { PlatformKind } from './platforms';

export type DeathCause = 'fall' | EnemyKind;
export type LessonId = 'move' | 'wrap' | 'cooker' | 'shoot' | 'stomp';

interface At {
  x: number;
  y: number;
}

export type SimEvent =
  | ({ type: 'landed'; platform: PlatformKind; id: number; cooker: boolean } & At)
  | ({ type: 'broke'; platform: PlatformKind; id: number } & At)
  | ({ type: 'shot'; triple: boolean } & At)
  | ({ type: 'stomped' | 'shotDown' | 'smashed'; enemy: EnemyKind } & At)
  | ({ type: 'warned'; enemy: EnemyKind } & At)
  | ({ type: 'struck' } & At)
  | ({ type: 'hit'; enemy: EnemyKind; chai: number } & At)
  | ({ type: 'blocked'; enemy: EnemyKind } & At)
  | ({ type: 'biscuit' } & At)
  | ({ type: 'pickup'; pickup: PickupKind } & At)
  | { type: 'powerEnded'; pickup: 'chhatri' | 'rocket' | 'adrak' }
  | ({ type: 'streak'; count: number; bonus: number } & At)
  | { type: 'wrapped' }
  | { type: 'learned'; lesson: LessonId }
  | { type: 'zoneEntered'; index: number }
  | { type: 'runOver'; cause: DeathCause };
