<script lang="ts">
	interface Props {
		down: number[];
		up: number[];
	}

	const WIDTH = 230;
	const HEIGHT = 64;
	const SAMPLES = 40;

	let { down, up }: Props = $props();

	let peak = $derived(Math.max(1, ...down, ...up));

	const line = (samples: number[]) =>
		samples.map((value, index) => `${((index + SAMPLES - samples.length) / (SAMPLES - 1)) * WIDTH},${HEIGHT - 2 - (value / peak) * (HEIGHT - 4)}`).join(' ');

	const area = (samples: number[]) =>
		samples.length ? `${((SAMPLES - samples.length) / (SAMPLES - 1)) * WIDTH},${HEIGHT} ${line(samples)} ${WIDTH},${HEIGHT}` : '';
</script>

<svg class="graph" viewBox="0 0 {WIDTH} {HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
	<polygon points={area(down)} fill="var(--tint-connections)" opacity="0.22" />
	<polyline points={line(up)} stroke="var(--text-muted)" opacity="0.6" />
	<polyline points={line(down)} stroke="var(--tint-connections)" />
</svg>

<style>
	.graph {
		min-width: 0;
		height: 48px;
		flex: 1;
	}

	polyline {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}
</style>
