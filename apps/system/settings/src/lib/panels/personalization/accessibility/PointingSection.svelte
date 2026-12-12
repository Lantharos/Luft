<script lang="ts">
	import { t } from '@luft/i18n';
	import Hourglass from '@luft/symbols/icons/hourglass';
	import Mouse from '@luft/symbols/icons/mouse';
	import Move from '@luft/symbols/icons/move';
	import ScanLine from '@luft/symbols/icons/scan-line';
	import SquareMousePointer from '@luft/symbols/icons/square-mouse-pointer';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { seconds } from './duration';
	import SliderCard from './SliderCard.svelte';

	type Mouse = {
		'dwell-click-enabled': boolean;
		'dwell-time': number;
		'secondary-click-enabled': boolean;
		'secondary-click-time': number;
	};

	const keyboard = useSettings<{ 'mousekeys-enable': boolean }>('org.gnome.desktop.a11y.keyboard', ['mousekeys-enable']);
	const mouse = useSettings<Mouse>('org.gnome.desktop.a11y.mouse', ['dwell-click-enabled', 'dwell-time', 'secondary-click-enabled', 'secondary-click-time']);
	const desktop = useSettings<{ 'locate-pointer': boolean }>('org.gnome.desktop.interface', ['locate-pointer']);
	const kestrel = useSettings<{ 'shake-to-find-pointer': boolean }>(KESTREL_SCHEMA, ['shake-to-find-pointer']);

	let dwell = $derived(mouse.values['dwell-click-enabled'] ?? false);
	let secondary = $derived(mouse.values['secondary-click-enabled'] ?? false);
</script>

<Group title={t('settings-accessibility-pointing')}>
	<Dash>
		<ToggleTile
			title={t('settings-accessibility-mouse-keys')}
			icon={Mouse}
			span={2}
			checked={keyboard.values['mousekeys-enable'] ?? false}
			onchange={(on) => keyboard.set('mousekeys-enable', on)}
		/>
		<ToggleTile title={t('settings-accessibility-dwell')} icon={Hourglass} span={2} checked={dwell} onchange={(on) => mouse.set('dwell-click-enabled', on)} />
		<ToggleTile title={t('settings-accessibility-hold')} icon={SquareMousePointer} span={2} checked={secondary} onchange={(on) => mouse.set('secondary-click-enabled', on)} />
		{#if dwell}
			<SliderCard
				title={t('settings-accessibility-dwell-time')}
				min={0.2}
				max={3}
				step={0.1}
				value={mouse.values['dwell-time'] ?? 1.2}
				format={seconds}
				onchange={(value) => mouse.set('dwell-time', value)}
			/>
		{/if}
		{#if secondary}
			<SliderCard
				title={t('settings-accessibility-hold-time')}
				min={0.5}
				max={3}
				step={0.1}
				value={mouse.values['secondary-click-time'] ?? 1.2}
				format={seconds}
				onchange={(value) => mouse.set('secondary-click-time', value)}
			/>
		{/if}
		<ToggleTile
			title={t('settings-accessibility-shake-pointer')}
			icon={Move}
			span={3}
			checked={kestrel.values['shake-to-find-pointer'] ?? true}
			onchange={(on) => kestrel.set('shake-to-find-pointer', on)}
		/>
		<ToggleTile
			title={t('settings-accessibility-locate-pointer')}
			icon={ScanLine}
			span={3}
			checked={desktop.values['locate-pointer'] ?? false}
			onchange={(on) => desktop.set('locate-pointer', on)}
		/>
	</Dash>
</Group>
