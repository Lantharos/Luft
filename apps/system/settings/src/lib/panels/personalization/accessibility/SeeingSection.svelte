<script lang="ts">
	import MoveHorizontal from '@luft/symbols/icons/move-horizontal';
	import Pause from '@luft/symbols/icons/pause';
	import Sparkles from '@luft/symbols/icons/sparkles';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { t } from '@luft/i18n';
	import AudioLines from '@luft/symbols/icons/audio-lines';
	import Eye from '@luft/symbols/icons/eye';
	import MousePointer from '@luft/symbols/icons/mouse-pointer-2';
	import Search from '@luft/symbols/icons/search';
	import Type from '@luft/symbols/icons/type';
	import { Select } from '@luft/ui';
	import ControlTile from '#lib/components/cards/ControlTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { commands } from '#lib/bindings.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { cursorSizes } from '../appearance/cursors/sizes';
	import SliderCard from './SliderCard.svelte';

	type Applications = {
		'screen-reader-enabled': boolean;
		'screen-magnifier-enabled': boolean;
	};

	type Interface = {
		'text-scaling-factor': number;
		'cursor-size': number;
		'enable-animations': boolean;
	};

	type A11yInterface = {
		'high-contrast': boolean;
		'reduced-motion': 'no-preference' | 'reduce';
	};

	const LARGE_TEXT = 1.25;

	const applications = useSettings<Applications>('org.gnome.desktop.a11y.applications', ['screen-reader-enabled', 'screen-magnifier-enabled']);
	const magnifier = useSettings<{ 'mag-factor': number }>('org.gnome.desktop.a11y.magnifier', ['mag-factor']);
	const a11y = useSettings<A11yInterface>('org.gnome.desktop.a11y.interface', ['high-contrast', 'reduced-motion']);
	const desktop = useSettings<Interface>('org.gnome.desktop.interface', ['text-scaling-factor', 'cursor-size', 'enable-animations']);

	type Motion = 'full' | 'reduced' | 'off';

	const MOTION_ICONS = { full: Sparkles, reduced: MoveHorizontal, off: Pause };

	let readerInstalled = $state(false);
	let motion = $derived<Motion>(
		!(desktop.values['enable-animations'] ?? true) ? 'off' : a11y.values['reduced-motion'] === 'reduce' ? 'reduced' : 'full'
	);
	let motions = $derived<{ value: Motion; label: string }[]>([
		{ value: 'full', label: t('settings-accessibility-motion-full') },
		{ value: 'reduced', label: t('settings-accessibility-motion-reduced') },
		{ value: 'off', label: t('settings-accessibility-motion-off') }
	]);

	function chooseMotion(choice: Motion) {
		desktop.set('enable-animations', choice !== 'off');
		if (choice !== 'off') a11y.set('reduced-motion', choice === 'reduced' ? 'reduce' : 'no-preference');
	}
	let zoomed = $derived(applications.values['screen-magnifier-enabled'] ?? false);

	let sizes = $derived(cursorSizes());

	const times = (factor: number) => t('settings-accessibility-zoom-factor', { factor });

	void commands.accessibilityScreenReader().then((installed) => (readerInstalled = installed));
</script>

<OptionTiles title={t('settings-accessibility-motion')} options={motions} value={motion} onchange={chooseMotion}>
	{#snippet visual(option)}
		{const Icon = $derived(MOTION_ICONS[option.value])}
		<Icon size={26} />
	{/snippet}
</OptionTiles>

<Group title={t('settings-accessibility-seeing')}>
	<Dash>
		{#if readerInstalled}
			<ToggleTile
				title={t('settings-accessibility-screen-reader')}
				icon={AudioLines}
				span={2}
				checked={applications.values['screen-reader-enabled'] ?? false}
				onchange={(on) => applications.set('screen-reader-enabled', on)}
			/>
		{/if}
		<ToggleTile title={t('settings-accessibility-zoom')} icon={Search} span={2} checked={zoomed} onchange={(on) => applications.set('screen-magnifier-enabled', on)} />
		<ToggleTile
			title={t('settings-accessibility-large-text')}
			icon={Type}
			span={2}
			checked={(desktop.values['text-scaling-factor'] ?? 1) > 1}
			onchange={(on) => (on ? desktop.set('text-scaling-factor', LARGE_TEXT) : desktop.reset('text-scaling-factor'))}
		/>
		{#if zoomed}
			<SliderCard
				title={t('settings-accessibility-zoom-level')}
				span={6}
				min={1.25}
				max={8}
				step={0.25}
				value={magnifier.values['mag-factor'] ?? 2}
				format={times}
				onchange={(factor) => magnifier.set('mag-factor', factor)}
			/>
		{/if}
		<ToggleTile
			title={t('settings-accessibility-high-contrast')}
			icon={Eye}
			span={3}
			checked={a11y.values['high-contrast'] ?? false}
			onchange={(on) => a11y.set('high-contrast', on)}
		/>
		<ControlTile title={t('settings-accessibility-cursor-size')} icon={MousePointer}>
			<Select label={t('settings-accessibility-cursor-size')} options={sizes} value={desktop.values['cursor-size'] ?? 24} onchange={(size) => desktop.set('cursor-size', size)} />
		</ControlTile>
	</Dash>
</Group>
