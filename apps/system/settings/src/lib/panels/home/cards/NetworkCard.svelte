<script lang="ts">
	import EthernetPort from '@luft/symbols/icons/ethernet-port';
	import Wifi from '@luft/symbols/icons/wifi';
	import { t } from '@luft/i18n';
	import { signalLabel, speedLabel } from '#lib/panels/connections/network/describe.js';
	import type { NetworkState } from '#lib/panels/connections/network/state.svelte.js';
	import HomeCard from '../HomeCard.svelte';

	let { connections }: { connections: NetworkState } = $props();

	let wifi = $derived(connections.wifiConnection);
	let wired = $derived(connections.wiredConnection);
	let wifiOff = $derived(connections.network?.wifi?.enabled === false);
</script>

{#if wifi}
	<HomeCard icon={Wifi} tint="connections" link="network" title={wifi.ssid} detail={t('settings-home-signal', { quality: signalLabel(wifi.strength) })} />
{:else if wired}
	<HomeCard icon={EthernetPort} tint="connections" link="network" title={connections.wiredTitle(wired)} detail={wired.speed ? speedLabel(wired.speed) : null} />
{:else}
	<HomeCard icon={Wifi} tint="connections" link="network" title={wifiOff ? t('settings-home-wifi-off') : t('settings-home-offline')} />
{/if}
