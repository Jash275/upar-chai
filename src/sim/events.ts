import type { EnemyKind } from './enemies';
import type { PickupKind } from './pickups';
import type { PlatformKind } from './platforms';

export type DeathCause = 'fall' | EnemyKind;
export type LessonId = 'move' | 'wrap' | 'bellows' | 'shoot' | 'stomp';

interface At {
  x: number;
  y: number;
}

export type SimEvent =
  | ({ type: 'landed'; platform: PlatformKind; id: number; bellows: boolean } & At)
  | ({ type: 'broke'; platform: PlatformKind; id: number } & At)
  | ({ type: 'shot'; triple: boolean } & At)
  | ({ type: 'stomped' | 'shotDown' | 'smashed'; enemy: EnemyKind } & At)
  | ({ type: 'warned'; enemy: EnemyKind } & At)
  | ({ type: 'struck' } & At)
  | ({ type: 'hit'; enemy: EnemyKind; flame: number } & At)
  | ({ type: 'blocked'; enemy: EnemyKind } & At)
  | ({ type: 'firefly' } & At)
  | ({ type: 'pickup'; pickup: PickupKind } & At)
  | { type: 'powerEnded'; pickup: 'skylantern' | 'firework' | 'triple' }
  | ({ type: 'streak'; count: number; bonus: number } & At)
  | { type: 'wrapped' }
  | { type: 'learned'; lesson: LessonId }
  | { type: 'zoneEntered'; index: number }
  | { type: 'runOver'; cause: DeathCause };
