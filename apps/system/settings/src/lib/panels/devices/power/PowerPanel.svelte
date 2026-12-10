<script lang="ts">
	import { t } from '@luft/i18n';
	import Gauge from '@luft/symbols/icons/gauge';
	import Leaf from '@luft/symbols/icons/leaf';
	import Zap from '@luft/symbols/icons/zap';
	import { Row, Section, Segmented, Select, Switch } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { PowerState } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import BatteryHero from './battery/BatteryHero.svelte';
	import BatterySection from './battery/BatterySection.svelte';
	import DevicesSection from './DevicesSection.svelte';
	import { durationOptions } from './format';
	import KeyboardSection from './KeyboardSection.svelte';

	type Power = {
		'idle-dim': boolean;
		'sleep-inactive-ac-type': string;
		'sleep-inactive-ac-timeout': number;
		'sleep-inactive-battery-type': string;
		'sleep-inactive-battery-timeout': number;
		'power-button-action': string;
		'power-saver-profile-on-low-battery': boolean;
		'power-saver-battery-level': number;
	};
	type Source = 'ac' | 'battery';

	const MINUTE = 60;
	const SCREEN_DELAYS = [1, 2, 3, 5, 10, 15].map((minutes) => minutes * MINUTE);
	const SUSPEND_DELAYS = [15, 20, 30, 45, 60, 90, 120].map((minutes) => minutes * MINUTE);
	const PROFILES = [
		{ value: 'power-saver', label: 'settings-power-profile-saver', icon: Leaf },
		{ value: 'balanced', label: 'settings-power-profile-balanced', icon: Gauge },
		{ value: 'performance', label: 'settings-power-profile-performance', icon: Zap }
	];
	const SAVER_LEVELS = [20, 30, 40, 50];
	const LAP = 'lap-detected';
	const HOT = 'high-operating-temperature';

	const session = useSettings<{ 'idle-delay': number }>('org.gnome.desktop.session', ['idle-delay']);
	const power = useSettings<Power>('com.lantharos.kestrel.power', [
		'idle-dim',
		'sleep-inactive-ac-type',
		'sleep-inactive-ac-timeout',
		'sleep-inactive-battery-type',
		'sleep-inactive-battery-timeout',
		'power-button-action',
		'power-saver-profile-on-low-battery',
		'power-saver-battery-level'
	]);

	let state = $state<PowerState | null>(null);

	let profiles = $derived(state?.profiles ?? null);
	let saverLevels = $derived(SAVER_LEVELS.map((level) => ({ value: level, label: percent(level / 100) })));
	let profileOptions = $derived(
		PROFILES.filter((profile) => profiles?.available.includes(profile.value)).map((profile) => ({ value: profile.value, label: t(profile.label) }))
	);
	let limited = $derived(profiles && profiles.degraded.length && profiles.active === 'performance' ? limitation(profiles.degraded) : null);
	let buttonActions = $derived([
		{ value: 'suspend', label: t('settings-power-button-suspend') },
		...(state?.canHibernate ? [{ value: 'hibernate', label: t('settings-power-button-hibernate') }] : []),
		{ value: 'interactive', label: t('settings-power-button-ask') },
		{ value: 'nothing', label: t('settings-power-button-nothing') }
	]);

	function limitation(reasons: string[]) {
		const lap = reasons.includes(LAP);
		const hot = reasons.includes(HOT);
		if (lap && hot) return t('settings-power-limited-lap-hot');
		if (lap) return t('settings-power-limited-lap');
		if (hot) return t('settings-power-limited-hot');
		return t('settings-power-limited');
	}

	$effect(() => {
		void commands.powerState().then((current) => (state = current));
		return events.powerChanged((current) => (state = current));
	});

	async function chooseProfile(profile: string) {
		if (!state?.profiles) return;
		const previous = state.profiles.active;
		state.profiles.active = profile;
		try {
			await commands.powerSetProfile({ profile });
		} catch {
			state.profiles.active = previous;
		}
	}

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

{#if state?.battery}
	<BatteryHero battery={state.battery} />
{/if}

{#if profiles && profileOptions.length > 1}
	<OptionTiles title={t('settings-power-mode')} options={profileOptions} value={profiles.active} onchange={chooseProfile}>
		{#snippet visual(option)}
			{@const Icon = PROFILES.find((profile) => profile.value === option.value)!.icon}
			<Icon size={26} />
		{/snippet}
	</OptionTiles>
	{#if limited}
		<p class="-mt-5 px-2 text-[13px] text-[var(--text-muted)]">{limited}</p>
	{/if}
{/if}

{#if state?.battery}
	<BatterySection battery={state.battery} />
{/if}

{#if state?.devices.length}
	<DevicesSection devices={state.devices} />
{/if}

<Section>
	<Row title={t('settings-power-screen-off')} locked={policy.current?.['screen-lock']['screen-off'] != null}>
		<Select
			label={t('settings-power-screen-off')}
			options={durationOptions(SCREEN_DELAYS, session.values['idle-delay'] ?? 0)}
			value={session.values['idle-delay'] ?? 0}
			onchange={(seconds) => session.set('idle-delay', seconds)}
		/>
	</Row>
	<Row title={state?.battery ? t('settings-power-suspend-plugged-in') : t('settings-power-suspend-inactive')}>
		<Select
			label={state?.battery ? t('settings-power-suspend-plugged-in') : t('settings-power-suspend-inactive')}
			options={durationOptions(SUSPEND_DELAYS, suspendDelay('ac'))}
			value={suspendDelay('ac')}
			onchange={(seconds) => setSuspendDelay('ac', seconds)}
		/>
	</Row>
	{#if state?.battery}
		<Row title={t('settings-power-suspend-battery')}>
			<Select
				label={t('settings-power-suspend-battery')}
				options={durationOptions(SUSPEND_DELAYS, suspendDelay('battery'))}
				value={suspendDelay('battery')}
				onchange={(seconds) => setSuspendDelay('battery', seconds)}
			/>
		</Row>
	{/if}
</Section>

{#if state?.keyboard}
	<KeyboardSection keyboard={state.keyboard} />
{/if}

<MoreButton title={t('settings-power-more')}>
	<Section>
		{#if profiles && profileOptions.length > 1 && state?.battery}
			<Row title={t('settings-power-saver-low-battery')}>
				{#if power.values['power-saver-profile-on-low-battery'] ?? true}
					<Segmented
						label={t('settings-power-saver-level')}
						options={saverLevels}
						value={power.values['power-saver-battery-level'] ?? 30}
						onchange={(level) => power.set('power-saver-battery-level', level)}
					/>
				{/if}
				<Switch
					label={t('settings-power-saver-low-battery')}
					checked={power.values['power-saver-profile-on-low-battery'] ?? true}
					onchange={(on) => power.set('power-saver-profile-on-low-battery', on)}
				/>
			</Row>
		{/if}
		<Row title={t('settings-power-dim')} description={t('settings-power-dim-description')}>
			<Switch label={t('settings-power-dim')} checked={power.values['idle-dim'] ?? true} onchange={(on) => power.set('idle-dim', on)} />
		</Row>
		<Row title={t('settings-power-button')}>
			<Select
				label={t('settings-power-button')}
				options={buttonActions}
				value={power.values['power-button-action'] ?? 'interactive'}
				onchange={(action) => power.set('power-button-action', action)}
			/>
		</Row>
	</Section>
</MoreButton>
