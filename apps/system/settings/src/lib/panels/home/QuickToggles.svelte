<script lang="ts">
	import BellOff from '@luft/symbols/icons/bell-off';
	import Bluetooth from '@luft/symbols/icons/bluetooth';
	import Sun from '@luft/symbols/icons/sun';
	import Wifi from '@luft/symbols/icons/wifi';
	import { t } from '@luft/i18n';
	import { commands, type Bluetooth as BluetoothState } from '#lib/bindings.js';
	import type { NetworkState } from '#lib/panels/connections/network/state.svelte.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import QuickToggle from './QuickToggle.svelte';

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

<div class="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
	{#if wifi}
		<QuickToggle icon={Wifi} label={t('settings-network-wifi')} on={wifi.enabled} disabled={!wifi.hardwareEnabled} onchange={(enabled) => commands.networkSetWifi({ enabled })} />
	{/if}
	{#if adapter}
		<QuickToggle
			icon={Bluetooth}
			label={t('settings-page-bluetooth')}
			on={adapter.powered}
			disabled={adapter.blocked}
			onchange={(enabled) => commands.bluetoothSetPowered({ enabled })}
		/>
	{/if}
	{#if nightLight}
		<QuickToggle icon={Sun} label={t('settings-display-night-light')} on={night.values.enabled ?? false} onchange={(on) => night.set('enabled', on)} />
	{/if}
	<QuickToggle
		icon={BellOff}
		label={t('settings-home-do-not-disturb')}
		on={!(notifications.values['show-banners'] ?? true)}
		onchange={(on) => notifications.set('show-banners', !on)}
	/>
</div>
