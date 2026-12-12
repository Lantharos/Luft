import { t } from '@luft/i18n';
import { commands } from '#lib/bindings.js';
import type { Activity, Channel, Firmware, Schedule, UpdatePolicy } from '#lib/bindings.js';
import { updates } from '#lib/state/updates.svelte.js';
import { firmware } from './api';

export const SCHEDULES: Record<Schedule, string> = {
	daily: 'settings-updates-schedule-daily',
	weekly: 'settings-updates-schedule-weekly',
	never: 'settings-updates-schedule-never'
};

export const CHANNELS: Record<Channel, string> = { stable: 'settings-updates-channel-stable', nightly: 'settings-updates-channel-nightly' };

export const OTHER: Record<Channel, Channel> = { stable: 'nightly', nightly: 'stable' };

export function useUpdateSettings() {
	let preferences = $state<UpdatePolicy | null>(null);
	let devices = $state.raw<Firmware[]>([]);

	const channel = $derived.by(() => {
		const choice = updates.overview?.system.channel;
		return choice ? (choice.waiting ? OTHER[choice.chosen] : choice.chosen) : null;
	});

	const summary = $derived(
		[preferences && t(SCHEDULES[preferences.schedule]), channel && t(CHANNELS[channel]), devices.length ? t('settings-system-firmware-count', { count: devices.length }) : null]
			.filter(Boolean)
			.join(' · ')
	);

	const loadDevices = async () => void (devices = await firmware().catch(() => []));

	let previous: Activity['running'] = null;
	$effect(() => {
		const running = updates.activity.running;
		if (previous === 'firmware' && running !== 'firmware') void loadDevices();
		previous = running;
	});

	void loadDevices();
	void commands.updatesPreferences().then((loaded) => (preferences = loaded));

	return {
		get preferences() {
			return preferences;
		},
		get firmware() {
			return devices;
		},
		get summary() {
			return summary;
		},
		async change(next: Partial<UpdatePolicy>) {
			if (!preferences) return;
			const before = preferences;
			preferences = { ...preferences, ...next };
			await commands.updatesSetPreferences(preferences).catch(() => (preferences = before));
		}
	};
}
