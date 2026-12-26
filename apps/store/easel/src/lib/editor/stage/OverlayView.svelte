<script lang="ts">
	import { applyProjective } from '#lib/gpu/matrix.js';
	import { arrowHead, type ShapeSpec } from '#lib/raster/shapes.js';
	import type { Viewport } from '#lib/viewport/viewport.svelte.js';
	import Loupe from './Loupe.svelte';
	import type { Overlay } from './overlay';

	interface Props {
		viewport: Viewport;
		overlay: Overlay | null;
		shape: ShapeSpec | null;
		cursor: { x: number; y: number; radius: number } | null;
		width: number;
		height: number;
	}

	let { viewport, overlay, shape, cursor, width, height }: Props = $props();

	let view = $derived.by(() => {
		const [e, f] = viewport.toScreen(0, 0);
		const [a, b] = viewport.toScreen(1, 0);
		const [c, d] = viewport.toScreen(0, 1);
		return `matrix(${a - e} ${b - f} ${c - e} ${d - f} ${e} ${f})`;
	});
	let tilt = $derived((viewport.angle * 180) / Math.PI);

	function corners(entry: Extract<Overlay, { kind: 'transform' }>) {
		const { x, y, width: w, height: h, matrix } = entry;
		return [applyProjective(matrix, x, y), applyProjective(matrix, x + w, y), applyProjective(matrix, x + w, y + h), applyProjective(matrix, x, y + h)].map(([px, py]) => viewport.toScreen(px, py));
	}
</script>

<svg class="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
	{#if overlay?.kind === 'marquee'}
		{const rect = $derived(overlay.rect)}
		<g transform={view}>
			{#if overlay.shape === 'ellipse'}
				<ellipse class="ants" cx={rect.x + rect.width / 2} cy={rect.y + rect.height / 2} rx={rect.width / 2} ry={rect.height / 2} vector-effect="non-scaling-stroke" />
			{:else}
				<rect class="ants" x={rect.x} y={rect.y} width={rect.width} height={rect.height} vector-effect="non-scaling-stroke" />
			{/if}
		</g>
	{:else if overlay?.kind === 'lasso'}
		<g transform={view}>
			<polyline class="ants" points={overlay.points.join(' ')} vector-effect="non-scaling-stroke" />
		</g>
	{:else if overlay?.kind === 'line'}
		{const [x1, y1] = $derived(viewport.toScreen(...overlay.from))}
		{const [x2, y2] = $derived(viewport.toScreen(...overlay.to))}
		<line class="guide" {x1} {y1} {x2} {y2} />
		<circle class="handle" cx={x1} cy={y1} r="5" />
		<circle class="handle" cx={x2} cy={y2} r="5" />
	{:else if overlay?.kind === 'transform'}
		{const points = $derived(corners(overlay))}
		<polygon class="frame" points={points.map(([x, y]) => `${x},${y}`).join(' ')} />
		{#each points as [x, y], index (index)}
			<rect class="handle" x={x - 5} y={y - 5} width="10" height="10" rx="3" transform="rotate({tilt} {x} {y})" />
		{/each}
	{:else if overlay?.kind === 'point'}
		{const [x, y] = $derived(viewport.toScreen(overlay.x, overlay.y))}
		<path class="guide" d="M{x - 9} {y}H{x + 9}M{x} {y - 9}V{y + 9}" />
		<circle class="guide" cx={x} cy={y} r="5" />
	{:else if overlay?.kind === 'crop'}
		{const rect = $derived(overlay.rect)}
		{const corner = $derived(18 / viewport.scale)}
		{const right = $derived(rect.x + rect.width)}
		{const bottom = $derived(rect.y + rect.height)}
		<g transform={view}>
			<path class="shade" fill-rule="evenodd" d="M0 0h{width}v{height}h{-width}Z M{rect.x} {rect.y}v{rect.height}h{rect.width}v{-rect.height}Z" />
			<rect class="frame" x={rect.x} y={rect.y} width={rect.width} height={rect.height} vector-effect="non-scaling-stroke" />
			{#each [1, 2] as third (third)}
				<line class="third" x1={rect.x + (rect.width * third) / 3} y1={rect.y} x2={rect.x + (rect.width * third) / 3} y2={bottom} vector-effect="non-scaling-stroke" />
				<line class="third" x1={rect.x} y1={rect.y + (rect.height * third) / 3} x2={right} y2={rect.y + (rect.height * third) / 3} vector-effect="non-scaling-stroke" />
			{/each}
			<path
				class="corner"
				d="M{rect.x} {rect.y + corner}V{rect.y}H{rect.x + corner} M{right - corner} {rect.y}H{right}V{rect.y + corner} M{right} {bottom - corner}V{bottom}H{right - corner} M{rect.x + corner} {bottom}H{rect.x}V{bottom - corner}"
				vector-effect="non-scaling-stroke"
			/>
		</g>
	{/if}
	{#if shape}
		<g transform={view} style:color={shape.color}>
			{#if shape.kind === 'rectangle'}
				<rect class={['shape', shape.filled && 'filled']} x={Math.min(shape.from[0], shape.to[0])} y={Math.min(shape.from[1], shape.to[1])} width={Math.abs(shape.to[0] - shape.from[0])} height={Math.abs(shape.to[1] - shape.from[1])} stroke-width={shape.width} />
			{:else if shape.kind === 'ellipse'}
				<ellipse class={['shape', shape.filled && 'filled']} cx={(shape.from[0] + shape.to[0]) / 2} cy={(shape.from[1] + shape.to[1]) / 2} rx={Math.abs(shape.to[0] - shape.from[0]) / 2} ry={Math.abs(shape.to[1] - shape.from[1]) / 2} stroke-width={shape.width} />
			{:else}
				<line class="shape" x1={shape.from[0]} y1={shape.from[1]} x2={shape.to[0]} y2={shape.to[1]} stroke-width={shape.width} />
				{#if shape.kind === 'arrow'}
					<polyline class="shape" points={arrowHead(shape.from, shape.to, shape.width).map((point) => point.join(',')).join(' ')} stroke-width={shape.width} />
				{/if}
			{/if}
		</g>
	{/if}
	{#if cursor}
		{const [x, y] = $derived(viewport.toScreen(cursor.x, cursor.y))}
		<circle class="cursor-ring" cx={x} cy={y} r={Math.max(1.5, cursor.radius * viewport.scale)} />
		<circle class="cursor-ring inner" cx={x} cy={y} r={Math.max(1.5, cursor.radius * viewport.scale)} />
	{/if}
</svg>

{#if overlay?.kind === 'loupe'}
	{const [x, y] = $derived(viewport.toScreen(overlay.x + 0.5, overlay.y + 0.5))}
	<Loupe {x} {y} width={viewport.width} pixels={overlay.pixels} color={overlay.color} />
{/if}

<style>
	svg * {
		fill: none;
	}

	.ants {
		stroke: #fff;
		stroke-width: 1.5;
		stroke-dasharray: 6 5;
		filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.8));
	}

	.guide,
	.frame {
		stroke: #fff;
		stroke-width: 1.5;
		filter: drop-shadow(0 0 1.5px rgba(0, 0, 0, 0.7));
	}

	.third {
		stroke: rgba(255, 255, 255, 0.4);
		stroke-width: 1;
	}

	.shade {
		fill: rgba(0, 0, 0, 0.5);
	}

	.corner {
		stroke: #fff;
		stroke-width: 4;
		stroke-linecap: round;
	}

	.handle {
		fill: #fff;
		stroke: rgba(0, 0, 0, 0.35);
		stroke-width: 1;
	}

	.shape {
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.shape.filled {
		fill: currentColor;
		stroke: none;
	}

	.cursor-ring {
		stroke: rgba(0, 0, 0, 0.6);
		stroke-width: 2.5;
	}

	.cursor-ring.inner {
		stroke: #fff;
		stroke-width: 1;
	}
</style>
