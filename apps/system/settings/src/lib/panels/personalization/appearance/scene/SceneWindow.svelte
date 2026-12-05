<script lang="ts">
	import type { GlassStyle } from '../glass/glass.js';

	interface Props {
		glass: GlassStyle;
		accent: string;
		back?: boolean;
	}

	let { glass, accent, back = false }: Props = $props();
</script>

<span class="window {glass}" class:back style:--action={accent}>
	<span class="side"></span>
	<span class="main"></span>
	<span class="line wide"></span>
	<span class="line"></span>
	{#if !back}
		<span class="action"></span>
	{/if}
</span>

<style>
	.window {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: var(--corner) !important;
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.24);
		transition: border-radius var(--motion-standard) var(--ease-decelerate);
	}

	.main {
		position: absolute;
		inset: 0 0 0 30%;
		background: var(--window);
		transition: background-color var(--motion-standard) var(--ease-decelerate);
	}

	.back .main {
		background: color-mix(in oklab, var(--window) 92%, transparent);
	}

	.side {
		position: absolute;
		inset: 0 auto 0 0;
		width: 30%;
		background: color-mix(in oklab, var(--side) 62%, transparent);
		backdrop-filter: blur(10px);
	}

	.maris .side {
		background: color-mix(in oklab, var(--side) 86%, transparent);
		backdrop-filter: none;
	}

	.niko .side {
		background: color-mix(in oklab, var(--side) 72%, transparent);
		backdrop-filter: blur(14px) saturate(0.6);
	}

	.rina .side {
		background: color-mix(in oklab, var(--side) 30%, transparent);
		backdrop-filter: blur(2px);
		box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.35);
	}

	.line,
	.action {
		position: absolute;
		left: 38%;
		border-radius: var(--pill) !important;
	}

	.line {
		top: 34%;
		width: 34%;
		height: 7%;
		background: var(--line);
	}

	.line.wide {
		top: 18%;
		width: 50%;
	}

	.action {
		bottom: 14%;
		width: 24%;
		height: 13%;
		background: var(--action);
		transition: background-color var(--motion-standard) var(--ease-decelerate);
	}
</style>
