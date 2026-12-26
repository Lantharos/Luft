<script lang="ts">
	import { t } from '@luft/i18n';
	import type { Component } from 'svelte';
	import BatteryCharging from '@luft/symbols/icons/battery-charging';
	import BatteryMedium from '@luft/symbols/icons/battery-medium';
	import Gamepad from '@luft/symbols/icons/gamepad-2';
	import Headphones from '@luft/symbols/icons/headphones';
	import Keyboard from '@luft/symbols/icons/keyboard';
	import Mouse from '@luft/symbols/icons/mouse';
	import Pen from '@luft/symbols/icons/pen';
	import Smartphone from '@luft/symbols/icons/smartphone';
	import Speaker from '@luft/symbols/icons/speaker';
	import SquareMousePointer from '@luft/symbols/icons/square-mouse-pointer';
	import Tablet from '@luft/symbols/icons/tablet';
	import type { PowerDevice, PowerDeviceKind } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import Meter from '#lib/components/cards/Meter.svelte';
	import { percent } from '#lib/format.js';

	const KINDS: Record<PowerDeviceKind, { icon: Component; label: string }> = {
		mouse: { icon: Mouse, label: 'settings-power-device-mouse' },
		keyboard: { icon: Keyboard, label: 'settings-power-device-keyboard' },
		headphones: { icon: Headphones, label: 'settings-power-device-headphones' },
		speaker: { icon: Speaker, label: 'settings-power-device-speaker' },
		gamepad: { icon: Gamepad, label: 'settings-power-device-controller' },
		phone: { icon: Smartphone, label: 'settings-power-device-phone' },
		tablet: { icon: Tablet, label: 'settings-power-device-tablet' },
		pen: { icon: Pen, label: 'settings-power-device-pen' },
		touchpad: { icon: SquareMousePointer, label: 'settings-power-device-touchpad' },
		other: { icon: BatteryMedium, label: 'settings-power-device-other' }
	};

	let { devices }: { devices: PowerDevice[] } = $props();
</script>

<Group title={t('settings-power-devices')}>
	<Dash>
		{#each devices as device (device.id)}
			{const kind = $derived(KINDS[device.kind])}
			<Card title={device.name ?? t(kind.label)} icon={kind.icon} span={2}>
				{#snippet action()}
					{#if device.charging}<BatteryCharging size={15} aria-label={t('settings-power-charging')} class="text-[var(--success)]" />{/if}
				{/snippet}
				<BigValue value={percent(device.level / 100)} />
				<Meter level={device.level / 100} />
			</Card>
		{/each}
	</Dash>
</Group>
