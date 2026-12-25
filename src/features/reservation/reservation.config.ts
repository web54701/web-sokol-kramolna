import { ACTIVITIES, type Activity } from '../../shared/reservation-rules';

export type ReservationModeKey = Activity;

type ReservationModeConfig = {
  court: string;
  courtShort: string;
  unit: string;
  capacity: number | null;
};

export const MODES: Record<ReservationModeKey, ReservationModeConfig> = {
  tenis: {
    court: 'Kurt 1 · antuka',
    courtShort: 'Kurt 1',
    unit: 'kurtu',
    capacity: null,
  },
  gym: {
    court: 'Posilovna · vstup',
    courtShort: 'Posilovna',
    unit: 'vstupu',
    capacity: ACTIVITIES.gym.capacity,
  },
};
