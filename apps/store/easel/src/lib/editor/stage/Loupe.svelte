<script lang="ts">
	import { LOUPE_SPAN } from '#lib/tools/picker.js';

	interface Props {
		x: number;
		y: number;
		width: number;
		pixels: Uint8ClampedArray;
		color: string | null;
	}

	let { x, y, width, pixels, color }: Props = $props();

	const SIZE = 112;
	const LIFT = 36;

	let canvas = $state<HTMLCanvasElement>();
	let left = $derived(Math.min(Math.max(x - SIZE / 2, 8), width - SIZE - 8));
	let top = $derived(y - SIZE - LIFT < 8 ? y + LIFT : y - SIZE - LIFT);

	$effect(() => {
		canvas?.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(pixels), LOUPE_SPAN, LOUPE_SPAN), 0, 0);
	});
</script>

<div class="loupe" style:left="{left}px" style:top="{top}px" style:width="{SIZE}px" style:height="{SIZE}px" style:--picked={color ?? 'transparent'}>
	<canvas bind:this={canvas} width={LOUPE_SPAN} height={LOUPE_SPAN}></canvas>
	<span class="center" style:width="{SIZE / LOUPE_SPAN}px" style:height="{SIZE / LOUPE_SPAN}px"></span>
</div>

<style>
	.loupe {
		position: absolute;
		pointer-events: none;
		overflow: hidden;
		border-radius: 50%;
		background:
			repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0 / 16px 16px;
		box-shadow:
			0 0 0 6px var(--picked),
			0 0 0 7px rgba(0, 0, 0, 0.35),
			0 8px 24px rgba(0, 0, 0, 0.35);
	}

	canvas {
		width: 100%;
		height: 100%;
		image-rendering: pixelated;
	}

	.center {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		box-shadow:
			0 0 0 1px #fff,
			0 0 0 2px rgba(0, 0, 0, 0.6);
	}
</style>
