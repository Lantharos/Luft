import { t } from '@luft/i18n';
import { commands } from '#lib/bindings.js';
import type { User } from '#lib/bindings.js';
import { policy } from '#lib/state/policy.svelte.js';

const WAIT_FOR_PERMISSION = 300_000;

export const choosePicture = () => commands.usersChoosePicture({ timeoutMs: WAIT_FOR_PERMISSION });
export const changePassword = (current: string | null, password: string) =>
	commands.usersChangePassword({ current, password }, { timeoutMs: WAIT_FOR_PERMISSION });

export const displayName = (user: User) => user.realName || user.userName;
function confinedAs({ userName }: User) {
	const decided = policy.current;
	if (decided?.kiosk.account === userName) return t('settings-users-kiosk');
	if (decided?.['one-app'].accounts.includes(userName)) return t('settings-users-one-app');
	return null;
}

export const accountType = (user: User) => confinedAs(user) ?? (user.administrator ? t('settings-users-administrator') : t('settings-users-standard'));
