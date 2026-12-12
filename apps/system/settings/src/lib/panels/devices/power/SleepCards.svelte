<script lang="ts">
	import BatteryMedium from '@luft/symbols/icons/battery-medium';
	import Lock from '@luft/symbols/icons/lock';
	import Monitor from '@luft/symbols/icons/monitor';
	import Hourglass from '@luft/symbols/icons/hourglass';
	import { t } from '@luft/i18n';
	import { Select } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import { durationOptions } from './format';

	type Sleep = {
		'sleep-inactive-ac-type': string;
		'sleep-inactive-ac-timeout': number;
		'sleep-inactive-battery-type': string;
		'sleep-inactive-battery-timeout': number;
	};
	type Source = 'ac' | 'battery';

	const MINUTE = 60;
	const SCREEN_DELAYS = [1, 2, 3, 5, 10, 15].map((minutes) => minutes * MINUTE);
	const SUSPEND_DELAYS = [15, 20, 30, 45, 60, 90, 120].map((minutes) => minutes * MINUTE);

	let { battery }: { battery: boolean } = $props();

	const session = useSettings<{ 'idle-delay': number }>('org.gnome.desktop.session', ['idle-delay']);
	const power = useSettings<Sleep>('com.lantharos.kestrel.power', ['sleep-inactive-ac-type', 'sleep-inactive-ac-timeout', 'sleep-inactive-battery-type', 'sleep-inactive-battery-timeout']);

	let screenLocked = $derived(policy.current?.['screen-lock']['screen-off'] != null);
	let span = $derived(battery ? 2 : 3);

	const suspendKeys = (source: Source) => [`sleep-inactive-${source}-type`, `sleep-inactive-${source}-timeout`] as const;

	function suspendDelay(source: Source) {
		const [type, timeout] = suspendKeys(source);
		return power.values[type] === 'nothing' ? 0 : (power.values[timeout] ?? 0);
	}

	async function setSuspendDelay(source: Source, seconds: number) {
		const [type, timeout] = suspendKeys(source);
		if (seconds === 0) return power.set(type, 'nothing');
		await power.set(timeout, seconds);
		await power.set(type, 'suspend');
	}
</script>

<Dash>
	<Card title={t('settings-power-screen-off')} icon={Monitor} {span}>
		{#snippet action()}{#if screenLocked}<Lock size={13} aria-label={t('ui-row-managed')} />{/if}{/snippet}
		<Select
			label={t('settings-power-screen-off')}
			options={durationOptions(SCREEN_DELAYS, session.values['idle-delay'] ?? 0)}
			value={session.values['idle-delay'] ?? 0}
			disabled={screenLocked}
			onchange={(seconds) => session.set('idle-delay', seconds)}
		/>
	</Card>
	<Card title={battery ? t('settings-power-suspend-plugged-in') : t('settings-power-suspend-inactive')} icon={Hourglass} {span}>
		<Select
			label={battery ? t('settings-power-suspend-plugged-in') : t('settings-power-suspend-inactive')}
			options={durationOptions(SUSPEND_DELAYS, suspendDelay('ac'))}
			value={suspendDelay('ac')}
			onchange={(seconds) => setSuspendDelay('ac', seconds)}
		/>
	</Card>
	{#if battery}
		<Card title={t('settings-power-suspend-battery')} icon={BatteryMedium} {span}>
			<Select
				label={t('settings-power-suspend-battery')}
				options={durationOptions(SUSPEND_DELAYS, suspendDelay('battery'))}
				value={suspendDelay('battery')}
				onchange={(seconds) => setSuspendDelay('battery', seconds)}
			/>
		</Card>
	{/if}
</Dash>
