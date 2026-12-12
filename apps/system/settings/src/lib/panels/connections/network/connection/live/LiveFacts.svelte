<script lang="ts">
	import { t } from '@luft/i18n';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ValueChips from '#lib/components/values/ValueChips.svelte';
	import { percent } from '#lib/format.js';
	import { bandParts, speedParts } from '../../describe';
	import type { Live } from './live';
	import SignalBars from './SignalBars.svelte';

	let { live }: { live: Live } = $props();

	let speed = $derived(live.speed ? speedParts(live.speed) : null);
	let band = $derived(live.radio ? bandParts(live.radio.frequency) : null);
	let wireless = $derived(live.strength !== undefined);
	let ipv6 = $derived(live.details?.ipv6 ?? []);
	let mac = $derived(live.details?.mac);
</script>

<Dash>
	{#if live.strength !== undefined}
		<Card title={t('settings-network-detail-signal')} span={2}>
			{#snippet action()}<SignalBars strength={live.strength!} />{/snippet}
			<BigValue value={percent(live.strength / 100)} />
		</Card>
	{/if}
	{#if speed}
		<Card title={t('settings-network-detail-speed')} span={wireless ? 2 : 3}>
			<BigValue value={speed.value} unit={speed.unit} />
		</Card>
	{/if}
	{#if band && live.radio}
		<Card title={t('settings-network-detail-access-point')} span={2}>
			<BigValue value={band.value} unit={band.unit} />
			<span class="truncate font-mono text-[12.5px] text-[var(--text-muted)]" data-selectable>{live.radio.bssid}</span>
		</Card>
	{/if}
	{#if ipv6.length}
		<Card title={t('settings-network-detail-ipv6')} span={wireless ? 3 : 6}>
			<ValueChips title={t('settings-network-detail-ipv6')} values={ipv6} shown={1} />
		</Card>
	{/if}
	{#if mac}
		<Card title={t('settings-network-detail-mac')} span={3}>
			<span class="truncate font-mono text-[14px] leading-7" data-selectable>{mac}</span>
		</Card>
	{/if}
</Dash>
