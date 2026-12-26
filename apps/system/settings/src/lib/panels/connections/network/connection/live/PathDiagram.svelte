<script lang="ts">
	import Globe from '@luft/symbols/icons/globe';
	import Laptop from '@luft/symbols/icons/laptop';
	import RadioTower from '@luft/symbols/icons/radio-tower';
	import type { Component } from 'svelte';
	import { t } from '@luft/i18n';
	import type { Details } from '@luft/network';
	import ValueChips from '#lib/components/values/ValueChips.svelte';

	interface Stop {
		icon: Component;
		label: string;
		addresses: string[];
	}

	let { details }: { details: Details } = $props();

	let stops = $derived<Stop[]>(
		[
			{ icon: Laptop, label: t('settings-network-this-computer'), addresses: details.ipv4.length ? details.ipv4 : details.ipv6 },
			{ icon: RadioTower, label: t('settings-network-detail-router'), addresses: details.gateway ? [details.gateway] : [] },
			{ icon: Globe, label: t('settings-network-detail-dns'), addresses: details.dns }
		].filter((stop) => stop.addresses.length)
	);
</script>

<div class="path">
	{#each stops as stop, index (stop.label)}
		{#if index}<span class="link"></span>{/if}
		<div class={['stop', { here: index === 0 }]}>
			<span class="disc"><stop.icon size={22} /></span>
			<ValueChips title={stop.label} values={stop.addresses} shown={1} />
			<span class="text-[12.5px] text-[var(--text-muted)]">{stop.label}</span>
		</div>
	{/each}
</div>

<style>
	.path {
		display: flex;
		align-items: flex-start;
	}

	.stop {
		display: flex;
		min-width: 0;
		flex: 0 1 auto;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}

	.disc {
		display: grid;
		width: 48px;
		height: 48px;
		margin-bottom: 6px;
		place-items: center;
		border-radius: 15px;
		background: var(--control);
		color: var(--text-soft);
	}

	.here .disc {
		background: var(--tint-connections);
		color: #fff;
	}

	.link {
		flex: 1;
		min-width: 24px;
		height: 0;
		margin: 24px 14px 0;
		border-top: 2px dashed var(--hairline);
	}
</style>
