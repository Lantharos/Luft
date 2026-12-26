<script lang="ts">
	import ChevronsUpDown from '@luft/symbols/icons/chevrons-up-down';
	import Keyboard from '@luft/symbols/icons/keyboard';
	import MousePointer from '@luft/symbols/icons/mouse-pointer-2';
	import Hand from '@luft/symbols/icons/hand';
	import SquareMousePointer from '@luft/symbols/icons/square-mouse-pointer';
	import { t } from '@luft/i18n';
	import { Segmented, Switch } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import SpeedSlider from './SpeedSlider.svelte';

	type Touchpad = {
		'send-events': string;
		speed: number;
		'scroll-speed': number;
		'tap-to-click': boolean;
		'natural-scroll': boolean;
		'two-finger-scrolling-enabled': boolean;
		'edge-scrolling-enabled': boolean;
		'disable-while-typing': boolean;
		'click-method': string;
	};

	const touchpad = useSettings<Touchpad>('org.gnome.desktop.peripherals.touchpad', [
		'send-events',
		'speed',
		'scroll-speed',
		'tap-to-click',
		'natural-scroll',
		'two-finger-scrolling-enabled',
		'edge-scrolling-enabled',
		'disable-while-typing',
		'click-method'
	]);

	const SCROLL_SPEED_OCTAVES = 1.5;

	let off = $derived(touchpad.values['send-events'] === 'disabled');

	async function setScrolling(method: 'fingers' | 'edge') {
		await touchpad.set('two-finger-scrolling-enabled', method === 'fingers');
		await touchpad.set('edge-scrolling-enabled', method === 'edge');
	}
</script>

<Group title={t('settings-mouse-touchpad')}>
	{#snippet action()}
		<Switch label={t('settings-mouse-touchpad')} checked={!off} onchange={(on) => touchpad.set('send-events', on ? 'enabled' : 'disabled')} />
	{/snippet}
	<div class={['flex flex-col gap-2 transition-opacity', { 'opacity-45': off }]} inert={off}>
		<Dash>
			<Card title={t('settings-mouse-speed')} icon={MousePointer}>
				<SpeedSlider label={t('settings-mouse-touchpad-speed')} value={touchpad.values.speed ?? 0} disabled={off} onchange={(speed) => touchpad.set('speed', speed)} />
			</Card>
			<Card title={t('settings-mouse-touchpad-scroll-speed')} icon={ChevronsUpDown}>
				<SpeedSlider
					label={t('settings-mouse-touchpad-scroll-speed-label')}
					value={Math.log2(touchpad.values['scroll-speed'] ?? 1)}
					min={-SCROLL_SPEED_OCTAVES}
					max={SCROLL_SPEED_OCTAVES}
					disabled={off}
					onchange={(octaves) => touchpad.set('scroll-speed', 2 ** octaves)}
				/>
			</Card>
		</Dash>
		<Dash>
			<ToggleTile title={t('settings-mouse-touchpad-tap')} icon={Hand} span={2} checked={touchpad.values['tap-to-click'] ?? false} onchange={(on) => touchpad.set('tap-to-click', on)} />
			<ToggleTile
				title={t('settings-mouse-touchpad-natural-scrolling')}
				description={t('settings-mouse-touchpad-natural-scrolling-description')}
				icon={SquareMousePointer}
				span={2}
				checked={touchpad.values['natural-scroll'] ?? true}
				onchange={(on) => touchpad.set('natural-scroll', on)}
			/>
			<ToggleTile
				title={t('settings-mouse-touchpad-disable-typing')}
				description={t('settings-mouse-touchpad-disable-typing-description')}
				icon={Keyboard}
				span={2}
				checked={touchpad.values['disable-while-typing'] ?? true}
				onchange={(on) => touchpad.set('disable-while-typing', on)}
			/>
		</Dash>
		<Dash>
			<Card title={t('settings-mouse-touchpad-scroll-with')}>
				<Segmented
					label={t('settings-mouse-touchpad-scroll-with')}
					options={[
						{ value: 'fingers', label: t('settings-mouse-touchpad-two-fingers') },
						{ value: 'edge', label: t('settings-mouse-touchpad-scroll-edge') }
					]}
					value={touchpad.values['edge-scrolling-enabled'] && !touchpad.values['two-finger-scrolling-enabled'] ? 'edge' : 'fingers'}
					onchange={setScrolling}
				/>
			</Card>
			<Card title={t('settings-mouse-touchpad-secondary-click')}>
				<Segmented
					label={t('settings-mouse-touchpad-secondary-click')}
					options={[
						{ value: 'fingers', label: t('settings-mouse-touchpad-two-fingers') },
						{ value: 'areas', label: t('settings-mouse-touchpad-click-corner') }
					]}
					value={touchpad.values['click-method'] === 'areas' ? 'areas' : 'fingers'}
					onchange={(method) => touchpad.set('click-method', method)}
				/>
			</Card>
		</Dash>
	</div>
</Group>
