import { t } from '@luft/i18n';
import { PASSWORD_MINIMUM, passwordLevel } from './level';

export { PASSWORD_MINIMUM };

export interface PasswordStrength {
	level: 0 | 1 | 2 | 3;
	label: string;
}

export function passwordStrength(password: string, names: string[]): PasswordStrength {
	const level = passwordLevel(password, names);
	if (level === 0) return { level, label: t('ui-password-strength-minimum', { count: PASSWORD_MINIMUM }) };
	if (level === 1) return { level, label: t('ui-password-strength-weak') };
	if (level === 2) return { level, label: t('ui-password-strength-fair') };
	return { level, label: t('ui-password-strength-strong') };
}
