// Browser stand-in for src/config: real keys stay on the server (web/proxy.ts).
import { KEY_PLACEHOLDERS } from '../proxy';

export const KEYS = { ...KEY_PLACEHOLDERS };

export const isMockBus = () => false;
export const isMockBike = () => false;
