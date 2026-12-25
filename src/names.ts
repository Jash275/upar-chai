import type { DeathCause } from './sim/events';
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

export const CAUSE_TEXT: Record<DeathCause, string> = {
  fall: 'Pair phisla, chai giri',
  makkhi: 'Makkhi ne giraya',
};
