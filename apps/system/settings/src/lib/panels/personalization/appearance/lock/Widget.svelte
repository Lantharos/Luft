<script lang="ts">
	import { commands, events, type PowerState } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import { i18n } from '@luft/i18n';
	import Battery from '@luft/symbols/icons/battery-medium';
	import Sun from '@luft/symbols/icons/sun';
	import Weather from '@luft/symbols/icons/cloud-sun';
	import AnalogClock from '#lib/panels/system/language/datetime/AnalogClock.svelte';
	import type { Lock, Widget } from './lock.svelte';

	let { lock, widget }: { lock: Lock; widget: Widget } = $props();
	let battery = $state<number | null>(null);
	$effect(() => {
		if (widget !== 'battery') return;
		const update = (state: PowerState) => battery = state.battery?.level ?? null;
		void commands.powerState().then(update);
		return events.powerChanged(update);
	});
	const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
	const cities = ['Europe/Berlin', 'America/New_York', 'Asia/Tokyo'];
	const moons = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
	let phase = $derived(((+lock.now - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) % 1);
</script>

<span class="widget" aria-hidden="true">
	{#if widget === 'digital-clock'}
		<span class="font-semibold">{lock.time('centered')}</span>
		<span class="day">{lock.now.toLocaleDateString(i18n.formats, { day: 'numeric', month: 'short' })}</span>
	{:else if widget === 'analog-clock'}
		<AnalogClock {zone} now={+lock.now} />
	{:else if widget === 'world-clocks'}
		{#each cities as timeZone (timeZone)}
			<span class="day">{lock.now.toLocaleTimeString(i18n.formats, { timeZone, hour: 'numeric', minute: '2-digit' })}</span>
		{/each}
	{:else if widget === 'moon-phase'}
		<span class="moon">{moons[Math.round(phase * 8) % 8]}</span>
		<span>{Math.round(50 - 50 * Math.cos(phase * 2 * Math.PI))}%</span>
	{:else if widget === 'battery'}
		<Battery />
		{#if battery !== null}<span>{percent(battery / 100)}</span>{/if}
	{:else if widget === 'sun-arc'}
		<Sun />
	{:else}
		<Weather />
	{/if}
</span>

<style>
	.widget {
		display: flex;
		width: 1em;
		height: 1em;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.03em;
		overflow: hidden;
		border-radius: 25%;
		background: #0004;
		color: white;
		line-height: 1.08;
		font-variant-numeric: tabular-nums;
		--text: white;
		--text-muted: #fffc;
		--ink: white;
	}
	.widget > .day { font-size: 0.12em; }
	.widget > .moon { font-size: 0.38em; }
	.widget > span {
		font-size: 0.16em;
	}
	.widget > :global(svg) {
		width: 60%;
		height: 60%;
	}
</style>
