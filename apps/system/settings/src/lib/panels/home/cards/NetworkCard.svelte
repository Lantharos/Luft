<script lang="ts">
	import EthernetPort from '@luft/symbols/icons/ethernet-port';
	import Wifi from '@luft/symbols/icons/wifi';
	import { t } from '@luft/i18n';
	import { rateLabel, signalLabel, speedLabel } from '#lib/panels/connections/network/describe.js';
	import { Traffic } from '#lib/panels/connections/network/overview/traffic.svelte.js';
	import TrafficGraph from '#lib/panels/connections/network/overview/TrafficGraph.svelte';
	import type { NetworkState } from '#lib/panels/connections/network/state.svelte.js';
	import HomeCard from '../HomeCard.svelte';

	let { connections }: { connections: NetworkState } = $props();

	const traffic = new Traffic();

	let wifi = $derived(connections.wifiConnection);
	let wired = $derived(wifi ? undefined : connections.wiredConnection);
	let device = $derived(wifi ? connections.network!.wifi!.device : wired?.device);
	let wifiOff = $derived(connections.network?.wifi?.enabled === false);
	let rates = $derived(
		t('settings-home-rates', { down: rateLabel(traffic.down.at(-1) ?? 0), up: rateLabel(traffic.up.at(-1) ?? 0) })
	);

	$effect(() => {
		if (device) return traffic.follow(device);
	});
</script>

{#if wifi}
	<HomeCard icon={Wifi} tint="connections" link="network" size="large" title={wifi.ssid} detail={`${t('settings-home-signal', { quality: signalLabel(wifi.strength) })} · ${rates}`}>
		<TrafficGraph down={traffic.down} up={traffic.up} />
	</HomeCard>
{:else if wired}
	<HomeCard
		icon={EthernetPort}
		tint="connections"
		link="network"
		size="large"
		title={connections.wiredTitle(wired)}
		detail={wired.speed ? `${speedLabel(wired.speed)} · ${rates}` : rates}
	>
		<TrafficGraph down={traffic.down} up={traffic.up} />
	</HomeCard>
{:else}
	<HomeCard icon={Wifi} tint="connections" link="network" size="large" title={wifiOff ? t('settings-network-wifi-off') : t('settings-network-link-disconnected')} />
{/if}
