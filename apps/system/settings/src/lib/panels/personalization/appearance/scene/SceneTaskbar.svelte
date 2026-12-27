<script lang="ts">
	import GradientBlur from '../taskbar/GradientBlur.svelte';
	import StartMark from '../taskbar/StartMark.svelte';
	import { paintFor } from '../taskbar/paint';
	import { AppIcon } from '@luft/ui';
	import type { App } from '#lib/bindings.js';
	import type { GlassStyle } from '../glass/glass';
	import type { LaidBar } from './scene';

	interface Props {
		bar: LaidBar;
		material: GlassStyle;
		frost: number;
		scale: number;
		apps: App[];
		rounded: boolean;
	}

	let { bar, material, frost, scale, apps, rounded }: Props = $props();

	const DOCK_APPS = 5;
	const VERTICAL_APPS = 3;
	const ICON_SHARE = 0.62;

	let paint = $derived(paintFor(bar.look, material, frost));
	let button = $derived(bar.button * scale);
	let icon = $derived(Math.max(1, Math.round(button * ICON_SHARE)));
	let radius = $derived((8 + bar.pad) * scale);
	const px = (value: number) => `${value * scale}px`;
	let slots = $derived(Array.from({ length: bar.vertical ? VERTICAL_APPS : DOCK_APPS }, (_, index) => apps[index] ?? null));
</script>

<div class="taskbar" style:--surface={paint.surface} style:--backdrop={paint.backdrop} style:--ink={paint.ink} style:--focused={paint.focused} style:--button="{button}px" style:--radius="{rounded ? radius : 0}px" style:--slot-radius="{rounded ? button * 0.3 : 0}px">
	{#if bar.band}
		<span class={['bar', { floating: bar.shape === 'floating' }]} style:left={px(bar.band.x)} style:top={px(bar.band.y)} style:width={px(bar.band.width)} style:height={px(bar.band.height)}>
			{#if bar.look === 'gradient-blur'}<GradientBlur extended={bar.shape === 'bar'} edge={bar.edge} />{/if}
		</span>
	{/if}
	{#each bar.islands as island (island.elements.join(' '))}
		<span
			class={['island', { separate: !bar.band, vertical: bar.vertical }]}
			style:left={px(island.box.x)}
			style:top={px(island.box.y)}
			style:width={px(island.box.width)}
			style:height={px(island.box.height)}
		>
			{#if !bar.band && bar.look === 'gradient-blur'}<GradientBlur edge={bar.edge} />{/if}
			{#each island.elements as element (element)}
				{#if element === 'gust'}
					<span class="slot"><StartMark size={Math.round(button * 0.5)} /></span>
				{:else if element === 'dock'}
					{#each slots as app, index (index)}
						<span class={['slot', { focused: index === 0 }]}>
							{#if app}
								<AppIcon icon={app.icon} id={app.id} size={icon} />
							{:else}
								<span class="glyph"></span>
							{/if}
						</span>
					{/each}
				{:else if element === 'clock'}
					<span class={['clock', { vertical: bar.vertical }]}><span></span><span></span></span>
				{:else}
					<span class={['status', element === 'tray' && 'tray']}><span></span><span></span>{#if element !== 'tray'}<span></span>{/if}</span>
				{/if}
			{/each}
		</span>
	{/each}
</div>

<style>
	.taskbar {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.bar,
	.island {
		position: absolute;
		transition:
			left var(--spring-snappy-duration) var(--spring-snappy),
			top var(--spring-snappy-duration) var(--spring-snappy),
			width var(--spring-snappy-duration) var(--spring-snappy),
			height var(--spring-snappy-duration) var(--spring-snappy);
	}

	.bar,
	.island.separate {
		isolation: isolate;
	}

	.bar {
		background: var(--surface);
		backdrop-filter: var(--backdrop);
	}

	.bar.floating,
	.island.separate {
		border-radius: var(--radius) !important;
	}

	.island {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.island.separate {
		background: var(--surface);
		backdrop-filter: var(--backdrop);
	}

	.island.vertical {
		flex-direction: column;
	}

	.slot {
		display: grid;
		width: var(--button);
		height: var(--button);
		flex: none;
		place-items: center;
		border-radius: var(--slot-radius) !important;
	}

	.slot.focused {
		background: var(--focused);
	}

	.glyph {
		width: 62%;
		height: 62%;
		border-radius: var(--slot-radius) !important;
		background: var(--ink);
		opacity: 0.55;
	}

	.status,
	.clock {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		gap: calc(var(--button) * 0.22);
	}

	.status {
		width: calc(var(--button) * 2.4);
		height: var(--button);
	}

	.status.tray {
		width: calc(var(--button) * 0.9);
	}

	.vertical .status {
		width: var(--button);
		height: calc(var(--button) * 2.4);
		flex-direction: column;
	}

	.vertical .status.tray {
		height: calc(var(--button) * 0.9);
	}

	.status span {
		width: calc(var(--button) * 0.34);
		height: calc(var(--button) * 0.34);
		border-radius: var(--pill) !important;
		background: var(--ink);
		opacity: 0.8;
	}

	.tray span {
		width: calc(var(--button) * 0.22);
		height: calc(var(--button) * 0.22);
		opacity: 0.55;
	}

	.clock {
		width: calc(var(--button) * 2.6);
		height: var(--button);
		flex-direction: column;
		gap: calc(var(--button) * 0.12);
	}

	.clock.vertical {
		width: var(--button);
		height: calc(var(--button) * 1.4);
	}

	.clock span {
		width: 70%;
		height: calc(var(--button) * 0.16);
		border-radius: var(--pill) !important;
		background: var(--ink);
	}

	.clock span + span {
		width: 48%;
		opacity: 0.6;
	}
</style>
