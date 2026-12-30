<script lang="ts">
	import EthernetPort from '@luft/symbols/icons/ethernet-port';
	import Wifi from '@luft/symbols/icons/wifi';
	import { t } from '@luft/i18n';
	import { Switch } from '@luft/ui';
	import type { Network } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import IconTile from '#lib/components/tiles/IconTile.svelte';
	import type { Target } from '../../../../../../adler/connections/network/mac';
	import { linkLabel, radioBand, rateLabel, securityLabel, signalLabel, speedLabel } from '../describe';
	import type { NetworkState } from '../state.svelte';
	import { Traffic } from './traffic.svelte';
	import TrafficGraph from './TrafficGraph.svelte';

	interface Props {
		connections: NetworkState;
		network: Network;
		onconfigure: (target: Target, title: string) => void;
	}

	let { connections, network, onconfigure }: Props = $props();

	const traffic = new Traffic();

	let wifi = $derived(connections.wifiConnection);
	let wired = $derived(wifi ? undefined : connections.wiredConnection);
	let device = $derived(wifi ? network.wifi!.device : wired?.device);
	let band = $derived(wifi?.radio ? radioBand(wifi.radio.frequency) : null);

	let name = $derived.by(() => {
		if (wifi) return wifi.ssid;
		if (wired) return connections.wiredTitle(wired);
		return network.wifi && !network.wifi.enabled ? t('settings-network-wifi-off') : t('settings-network-not-connected');
	});
	let status = $derived.by(() => {
		if (wifi) return `${linkLabel(wifi.state)} · ${securityLabel(wifi.security)}`;
		if (wired) return connections.wiredSummary(wired);
		return network.wifi?.hardwareEnabled === false ? t('settings-network-wifi-hardware-off') : null;
	});

	$effect(() => {
		if (device) return traffic.follow(device);
	});

	function details() {
		if (wifi?.saved) onconfigure({ kind: 'wifi', path: wifi.saved, ssid: wifi.ssid }, wifi.ssid);
		else if (wired?.connection) onconfigure({ kind: 'wired', path: wired.connection, device: wired.device }, connections.wiredTitle(wired));
	}
</script>

{#snippet stat(value: string, label: string)}
	<div class="flex flex-col">
		<b class="text-[17px] font-semibold tabular-nums">{value}</b>
		<span class="text-[12.5px] text-[var(--text-muted)]">{label}</span>
	</div>
{/snippet}

<Hero class="@container">
	<div class="flex items-center gap-5 pr-40">
		<IconTile icon={wired ? EthernetPort : Wifi} tint="connections" size={58} />
		<div class="flex min-w-0 flex-col gap-0.5">
			<span class="truncate text-[22px] font-semibold tracking-[-0.015em]">{name}</span>
			{#if status}
				<span class="truncate text-[14px] text-[var(--text-muted)]">{status}</span>
			{/if}
		</div>
	</div>
	{#if device}
		<div class="mt-[18px] flex items-end gap-7">
			{#if wifi}
				{@render stat(signalLabel(wifi.strength), t('settings-network-detail-signal'))}
			{:else if wired?.speed}
				{@render stat(speedLabel(wired.speed), t('settings-network-detail-speed'))}
			{/if}
			{@render stat(rateLabel(traffic.down.at(-1) ?? 0), t('settings-network-down'))}
			{@render stat(rateLabel(traffic.up.at(-1) ?? 0), t('settings-network-up'))}
			{#if band}
				{@render stat(band, t('settings-network-detail-band'))}
			{/if}
			<TrafficGraph down={traffic.down} up={traffic.up} />
		</div>
	{/if}
	<div class="absolute top-5 right-5 flex items-center gap-2.5">
		{#if wifi?.saved || wired?.connection}
			<button type="button" class="button" onclick={details}>{t('settings-network-details')}</button>
		{/if}
		{#if network.wifi}
			{const radio = $derived(network.wifi)}
			<Switch label={t('settings-network-wifi')} checked={radio.enabled} disabled={!radio.hardwareEnabled} onchange={(enabled) => commands.networkSetWifi({ enabled })} />
		{/if}
	</div>
</Hero>
