<script lang="ts">
	import type { Battery } from '#lib/bindings.js';

	const LOW_LEVEL = 10;

	interface Props {
		battery: Battery;
		width: number;
		height: number;
	}

	let { battery, width, height }: Props = $props();

	let low = $derived(battery.charge === 'discharging' && battery.level <= LOW_LEVEL);
	let inset = $derived(Math.round(height / 11));
</script>

<span class={['shape', { low }]} style:width="{width}px" style:height="{height}px" style:padding="{inset}px" style:border-radius="{Math.round(height * 0.28)}px" aria-hidden="true">
	<i style:width="{battery.level}%" style:border-radius="{Math.round(height * 0.18)}px"></i>
	<b style:height="{Math.round(height * 0.32)}px"></b>
</span>

<style>
	.shape {
		position: relative;
		display: block;
		flex: none;
		box-shadow: inset 0 0 0 3px var(--control-hover);
	}

	i {
		display: block;
		height: 100%;
		background: var(--accent);
		transition: width var(--motion-standard) var(--ease-decelerate);
	}

	.low i {
		background: var(--danger);
	}

	b {
		position: absolute;
		top: 50%;
		right: -8px;
		width: 5px;
		translate: 0 -50%;
		border-radius: 0 4px 4px 0;
		background: var(--control-hover);
	}
</style>
