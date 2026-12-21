import { i18n, t } from '@luft/i18n';
import type { Disk } from '#lib/bindings.js';

export function unlockSummary({ unlock, privateHomes }: Disk, withoutKey: boolean) {
	if (privateHomes) return t(unlock.includes('tpm') ? 'settings-homes-trusted' : 'settings-homes-signed-in');
	if (unlock.includes('tpm') && withoutKey) return t('settings-encryption-unlocks-without-secure-boot');
	if (unlock.includes('tpm') && unlock.includes('pin')) return t('settings-encryption-unlocks-chip-pin');
	if (unlock.includes('tpm')) return t('settings-encryption-unlocks-chip');
	if (unlock.includes('passphrase')) return t('settings-encryption-unlocks-passphrase');
	if (unlock.includes('security-key')) return t('settings-encryption-unlocks-security-key');
	return t('settings-encryption-unlocks-recovery-key');
}

export const percent = (fraction: number) => new Intl.NumberFormat(i18n.formats, { style: 'percent' }).format(Math.floor(fraction * 100) / 100);

export function encryptionSummary(disk: Disk, withoutKey: boolean) {
	const args = { percent: percent(disk.progress) };
	if (disk.encrypting === 'after-restart') return t('settings-encryption-after-restart');
	if (disk.encrypting === 'encrypting') return t('settings-encryption-encrypting', args);
	if (disk.encrypting === 'waiting') return t('settings-encryption-encrypting-paused', args);
	if (disk.newKey === 'underway') return t('settings-encryption-new-key', { percent: percent(disk.newKeyProgress) });
	if (disk.newKey === 'waiting') return t('settings-encryption-new-key-waiting');
	if (disk.encrypted) return unlockSummary(disk, withoutKey);
	return disk.canEncrypt ? t('settings-encryption-not-encrypted') : t('settings-encryption-not-encrypted-reinstall');
}
