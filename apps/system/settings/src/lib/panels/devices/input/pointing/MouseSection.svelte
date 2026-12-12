<script lang="ts">
	import Gauge from '@luft/symbols/icons/gauge';
	import MousePointer from '@luft/symbols/icons/mouse-pointer-2';
	import Mouse from '@luft/symbols/icons/mouse';
	import { t } from '@luft/i18n';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import PrimaryButton from './PrimaryButton.svelte';
	import SpeedSlider from './SpeedSlider.svelte';

	type Mouse = {
		'left-handed': boolean;
		speed: number;
		'accel-profile': string;
		'natural-scroll': boolean;
	};

	const mouse = useSettings<Mouse>('org.gnome.desktop.peripherals.mouse', ['left-handed', 'speed', 'accel-profile', 'natural-scroll']);
</script>

<Group title={t('settings-mouse-mouse')}>
	<Dash>
		<PrimaryButton left={!mouse.values['left-handed']} onchange={(left) => mouse.set('left-handed', !left)} />
		<Card title={t('settings-mouse-speed')} icon={MousePointer} span={4}>
			<SpeedSlider label={t('settings-mouse-speed')} value={mouse.values.speed ?? 0} onchange={(speed) => mouse.set('speed', speed)} />
		</Card>
		<ToggleTile
			title={t('settings-mouse-acceleration')}
			description={t('settings-mouse-acceleration-description')}
			icon={Gauge}
			checked={mouse.values['accel-profile'] !== 'flat'}
			onchange={(on) => mouse.set('accel-profile', on ? 'default' : 'flat')}
		/>
		<ToggleTile
			title={t('settings-mouse-natural-scrolling')}
			description={t('settings-mouse-natural-scrolling-description')}
			icon={Mouse}
			checked={mouse.values['natural-scroll'] ?? false}
			onchange={(on) => mouse.set('natural-scroll', on)}
		/>
	</Dash>
</Group>
