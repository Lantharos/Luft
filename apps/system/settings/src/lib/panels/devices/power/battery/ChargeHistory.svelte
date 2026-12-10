<script lang="ts">
	import { commands } from '#lib/bindings.js';

	const WIDTH = 240;
	const HEIGHT = 56;

	let levels = $state<number[]>([]);

	let points = $derived(levels.map((level, index) => `${(index / Math.max(levels.length - 1, 1)) * WIDTH},${HEIGHT - 2 - (level / 100) * (HEIGHT - 4)}`).join(' '));

	void commands.powerChargeHistory().then((history) => (levels = history));
</script>

{#if levels.length > 1}
	<svg class="history" viewBox="0 0 {WIDTH} {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
		<polygon points="0,{HEIGHT} {points} {WIDTH},{HEIGHT}" />
		<polyline {points} />
	</svg>
{/if}

<style>
	.history {
		width: 240px;
		height: 56px;
		flex: none;
	}

	polygon {
		fill: var(--accent);
		opacity: 0.12;
	}

	polyline {
		fill: none;
		stroke: var(--accent);
		stroke-width: 2;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}
</style>
