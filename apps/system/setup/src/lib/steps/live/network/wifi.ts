import type { Security } from '#lib/bindings.js';

export const needsPassword = (security: Security) => security === 'psk' || security === 'sae' || security === 'wep';
