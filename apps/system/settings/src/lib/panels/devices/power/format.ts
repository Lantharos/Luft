import { t } from '@luft/i18n';
import { watts } from '@luft/ui';
import type { Battery } from '#lib/bindings.js';

export function duration(seconds: number) {
	const minutes = Math.round(seconds / 60);
	if (minutes < 1) return t('settings-power-duration-under-minute');
	if (minutes < 60) return t('settings-power-duration-minutes', { minutes });
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest ? t('settings-power-duration-hours-minutes', { hours, minutes: rest }) : t('settings-power-duration-hours', { hours });
}

export function durationOptions(seconds: number[], current: number) {
	const values = seconds.includes(current) || current === 0 ? seconds : [...seconds, current].sort((left, right) => left - right);
	return [...values.map((value) => ({ value, label: duration(value) })), { value: 0, label: t('settings-power-never') }];
}

export const wattHours = (value: number) => t('settings-power-watt-hours', { value });

export function batteryStatus(battery: Battery, withRate: boolean) {
	const power = withRate && battery.rate !== null ? watts(battery.rate) : null;
	switch (battery.charge) {
		case 'charging': {
			if (battery.untilFull <= 0) return power ? t('settings-power-charging-at', { power }) : t('settings-power-charging');
			const time = duration(battery.untilFull);
			return power ? t('settings-power-charging-at-until-full', { power, time }) : t('settings-power-charging-until-full', { time });
		}
		case 'discharging': {
			if (battery.untilEmpty <= 0) return power ? t('settings-power-on-battery-using', { power }) : t('settings-power-on-battery');
			const time = duration(battery.untilEmpty);
			return power ? t('settings-power-time-left-using', { power, time }) : t('settings-power-time-left', { time });
		}
		case 'full':
			return t('settings-power-full');
		case 'empty':
			return t('settings-power-empty');
		case 'not-charging':
			return t('settings-power-not-charging');
	}
}
