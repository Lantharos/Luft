<script lang="ts">
	import StartMark from '../StartMark.svelte';
	import BatteryFull from '@luft/symbols/icons/battery-full';
	import Puzzle from '@luft/symbols/icons/puzzle';
	import Volume2 from '@luft/symbols/icons/volume-2';
	import Wifi from '@luft/symbols/icons/wifi';
	import { AppIcon, appearance } from '@luft/ui';
	import type { App } from '#lib/bindings.js';
	import type { PreviewMetrics } from './metrics';
	import PreviewClock from './PreviewClock.svelte';

	interface Props {
		id: string;
		vertical: boolean;
		apps: App[];
		metrics: PreviewMetrics;
	}

	let { id, vertical, apps, metrics }: Props = $props();

	const RUNNING = 2;
	const VERTICAL_APPS = 3;
	const THIN = 24;
	let { button, icon, plate } = $derived(metrics);
	let originals = $derived((appearance.appIcons?.style ?? 'default') === 'default');
	let gustSize = $derived(Math.round(button * 0.5));
	let appIcon = $derived(originals ? icon : plate);
	let shownApps = $derived(vertical ? apps.slice(0, VERTICAL_APPS) : apps);
	let small = $derived(plate * 0.62);
</script>

<span class={['element', { vertical }]} style:--button="{button}px">
	{#if id === 'gust'}
		<span class="slot">
			<span class="gust"><StartMark size={gustSize} /></span>
		</span>
	{:else if id === 'dock'}
		{#each shownApps as app, index (app.id)}
			<span class={['slot', { focused: index === 0 }]}>
				<span class="icon"><AppIcon icon={app.icon} id={app.id} size={appIcon} /></span>
				{#if index < RUNNING}
					<span class="dot"></span>
				{/if}
			</span>
		{/each}
	{:else if id === 'tray'}
		<span class="tray"><span></span><span></span></span>
	{:else if id === 'status'}
		<span class="status">
			<Wifi size={small} />
			<Volume2 size={small} />
			<BatteryFull size={small} />
		</span>
	{:else if id === 'clock'}
		<PreviewClock {vertical} thin={metrics.height < THIN} />
	{:else}
		<span class="status"><Puzzle size={small} /></span>
	{/if}
</span>

<style>
	.element {
		display: flex;
		align-items: center;
		gap: 1px;
		color: var(--ink);
	}

	.element.vertical {
		flex-direction: column;
	}

	.slot {
		position: relative;
		display: grid;
		width: var(--button);
		height: var(--button);
		place-items: center;
		border-radius: 8px;
	}

	.slot.focused {
		background: var(--focused);
	}

	.gust,
	.icon {
		display: grid;
		filter: var(--icon-halo);
	}

	.dot {
		position: absolute;
		bottom: 0;
		left: 50%;
		width: 3px;
		height: 3px;
		border-radius: 1.5px;
		background: var(--dot);
		transform: translateX(-50%);
	}

	.focused .dot {
		width: 8px;
		background: var(--focused-dot);
	}

	.vertical .dot {
		top: 50%;
		bottom: auto;
		left: 0;
		transform: translateY(-50%);
	}

	.vertical .focused .dot {
		width: 3px;
		height: 8px;
	}

	.tray {
		display: flex;
		gap: 2px;
		padding: 0 4px;
	}

	.vertical .tray {
		flex-direction: column;
		padding: 4px 0;
	}

	.tray span {
		width: 6px;
		height: 6px;
		border-radius: 2px;
		background: currentColor;
		opacity: 0.55;
	}

	.status {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 0 4px;
	}

	.vertical .status {
		flex-direction: column;
		gap: 4px;
		padding: 4px 0;
	}

	.status > :global(svg) {
		filter: var(--status-icon-halo);
	}
</style>
