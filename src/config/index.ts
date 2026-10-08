import { KEYS } from './keys.local';

export { KEYS };

export const isMockBus = () => KEYS.seoulBus.trim() === '';
export const isMockBike = () => KEYS.seoulBike.trim() === '';
