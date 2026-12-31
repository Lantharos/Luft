import { i18n, t } from '@luft/i18n';
import type { Disk } from '#lib/bindings.js';

export const percent = (fraction: number) => new Intl.NumberFormat(i18n.formats, { style: 'percent' }).format(Math.floor(fraction * 100) / 100);

export function encryptionSummary({ encrypted, trusted }: Disk) {
	if (!encrypted) return t('settings-encryption-not-encrypted');
	return t(trusted ? 'settings-homes-trusted' : 'settings-homes-signed-in');
}
