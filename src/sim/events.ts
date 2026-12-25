import type { PlatformKind } from './platforms';
import type { EnemyKind } from './enemies';

export type DeathCause = 'fall' | EnemyKind;

export type SimEvent =
  | { type: 'landed'; platform: PlatformKind; id: number; x: number; y: number }
  | { type: 'broke'; id: number; x: number; y: number }
  | { type: 'shot'; x: number; y: number }
  | { type: 'stomped'; enemy: EnemyKind; x: number; y: number }
  | { type: 'shotDown'; enemy: EnemyKind; x: number; y: number }
  | { type: 'hit'; enemy: EnemyKind; chai: number; x: number; y: number }
  | { type: 'biscuit'; x: number; y: number }
  | { type: 'zoneEntered'; index: number }
  | { type: 'runOver'; cause: DeathCause };
