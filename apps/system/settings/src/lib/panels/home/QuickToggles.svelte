<script lang="ts">
	import BellOff from '@luft/symbols/icons/bell-off';
	import Bluetooth from '@luft/symbols/icons/bluetooth';
	import Sun from '@luft/symbols/icons/sun';
	import Wifi from '@luft/symbols/icons/wifi';
	import { t } from '@luft/i18n';
	import { commands, type Bluetooth as BluetoothState } from '#lib/bindings.js';
	import type { NetworkState } from '#lib/panels/connections/network/state.svelte.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';

	interface Props {
		connections: NetworkState;
		bluetooth: BluetoothState | null;
		nightLight: boolean;
	}

	let { connections, bluetooth, nightLight }: Props = $props();

	const night = useSettings<{ enabled: boolean }>('com.lantharos.kestrel.night-light', ['enabled']);
	const notifications = useSettings<{ 'show-banners': boolean }>('org.gnome.desktop.notifications', ['show-banners']);

	let wifi = $derived(connections.network?.wifi);
	let adapter = $derived(bluetooth?.adapter);
</script>

<div class="flex flex-wrap gap-3 *:flex-[1_1_180px]">
	{#if wifi}
		<ToggleTile icon={Wifi} title={t('settings-network-wifi')} checked={wifi.enabled} disabled={!wifi.hardwareEnabled} onchange={(enabled) => commands.networkSetWifi({ enabled })} />
	{/if}
	{#if adapter}
		<ToggleTile
			icon={Bluetooth}
			title={t('settings-page-bluetooth')}
			checked={adapter.powered}
			disabled={adapter.blocked}
			onchange={(enabled) => commands.bluetoothSetPowered({ enabled })}
		/>
	{/if}
	{#if nightLight}
		<ToggleTile icon={Sun} title={t('settings-display-night-light')} checked={night.values.enabled ?? false} onchange={(on) => night.set('enabled', on)} />
	{/if}
	<ToggleTile
		icon={BellOff}
		title={t('settings-home-do-not-disturb')}
		checked={!(notifications.values['show-banners'] ?? true)}
		onchange={(on) => notifications.set('show-banners', !on)}
	/>
</div>
