import { t } from '@luft/i18n';
import type { Activity } from '#lib/bindings.js';

/** Whether the download is in and the system packages are being built for it, which can't be stopped. */
export const building = (activity: Activity) => activity.running !== 'firmware' && activity.progress?.stage === 'installing';

export function describe(activity: Activity) {
	if (building(activity)) return t('settings-updates-building');
	switch (activity.running) {
		case 'check':
			return t('settings-updates-checking');
		case 'download':
			return t('settings-updates-downloading');
		case 'rollback':
			return t('settings-updates-rolling-back');
		case 'switch':
			return activity.target === 'nvidia' ? t('settings-updates-switching-nvidia') : t('settings-updates-switching-standard');
		case 'channel':
			return activity.target === 'stable' ? t('settings-updates-moving-stable') : t('settings-updates-moving-nightly');
		default:
			return null;
	}
}

export const fractionOf = (activity: Activity) => activity.progress?.fraction ?? null;

