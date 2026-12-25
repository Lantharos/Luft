<script lang="ts">
	import { t } from '@luft/i18n';
	import { appearance } from '@luft/ui';
	import { mix, readPalette, type Palette } from './colors';
	import { layoutLabel, lettering, type Label } from './labels';
	import { squarify, type Rect } from './squarify';
	import type { Tile } from './tiles';

	interface Props {
		tiles: Tile[];
		hovered: string | null;
		onhover: (key: string | null) => void;
		onopen: (tile: Tile) => void;
	}

	let { tiles, hovered, onhover, onopen }: Props = $props();

	const HEIGHT = 300;
	const GAP = 1.5;

	let host = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	let palette = $state.raw<Palette | null>(null);
	let fonts = $state(0);

	let rects = $derived(squarify(tiles.map((tile) => tile.size), { x: 0, y: 0, w: width, h: HEIGHT }));
	let letters = $derived(lettering(appearance.fontSans, appearance.typography.textScale));
	let labels = $derived.by(() => {
		void fonts;
		return tiles.map((tile, index) => {
			const rect = rects[index];
			return rect ? layoutLabel(tile, inset(rect, GAP), letters) : null;
		});
	});

	$effect(() => {
		void appearance.scheme;
		void appearance.colors;
		void appearance.pureBlack;
		const frame = requestAnimationFrame(() => host && (palette = readPalette(host)));
		return () => cancelAnimationFrame(frame);
	});

	$effect(() => {
		void Promise.all([document.fonts.load(letters.name), document.fonts.load(letters.size)]).then(() => (fonts += 1));
	});

	$effect(() => {
		void fonts;
		if (canvas && palette && width > 0) draw(canvas, palette);
	});

	function inset({ x, y, w, h }: Rect, amount: number): Rect {
		return { x: x + amount, y: y + amount, w: Math.max(0, w - amount * 2), h: Math.max(0, h - amount * 2) };
	}

	function fill(context: CanvasRenderingContext2D, rect: Rect, color: string, radius: number) {
		if (rect.w <= 0 || rect.h <= 0) return;
		context.fillStyle = color;
		context.beginPath();
		context.roundRect(rect.x, rect.y, rect.w, rect.h, Math.min(radius, rect.w / 2, rect.h / 2));
		context.fill();
	}

	function background(tile: Tile, colors: Palette, lit: boolean) {
		if (tile.kind === 'dir' || tile.kind === 'part') return mix(colors.tones[tile.tone], lit ? 0.24 : 0.16);
		if (tile.kind === 'file') return mix(colors.ink, lit ? 0.15 : 0.1);
		return mix(colors.ink, lit ? 0.09 : 0.05);
	}

	function drawTile(context: CanvasRenderingContext2D, tile: Tile, rect: Rect, label: Label | null, colors: Palette) {
		const box = inset(rect, GAP);
		const lit = hovered === tile.key;
		fill(context, box, background(tile, colors, lit), 7);
		if (tile.kind === 'dir' && tile.inner.length) {
			const area = label ? { x: box.x + 6, y: box.y + label.height, w: box.w - 12, h: Math.max(0, box.h - label.height - 6) } : inset(box, 4);
			const shown = tile.inner.reduce((sum, size) => sum + size, 0);
			const sizes = [...tile.inner, Math.max(0, tile.size - shown)];
			const inner = squarify(sizes, area);
			inner.slice(0, tile.inner.length).forEach((rect) => rect && fill(context, inset(rect, 1), mix(colors.tones[tile.tone], lit ? 0.42 : 0.32), 4));
		}
		if (!label) return;
		context.save();
		context.beginPath();
		context.rect(box.x, box.y, box.w, box.h);
		context.clip();
		context.font = letters.size;
		context.fillStyle = colors.muted;
		if (label.size) context.fillText(label.size.text, box.x + label.size.x, box.y + label.size.y);
		context.font = letters.name;
		context.fillStyle = colors.text;
		label.lines.forEach(({ text, x, y }) => context.fillText(text, box.x + x, box.y + y));
		context.restore();
	}

	function draw(target: HTMLCanvasElement, colors: Palette) {
		const scale = window.devicePixelRatio || 1;
		target.width = Math.round(width * scale);
		target.height = Math.round(HEIGHT * scale);
		const context = target.getContext('2d');
		if (!context) return;
		context.setTransform(scale, 0, 0, scale, 0, 0);
		context.clearRect(0, 0, width, HEIGHT);
		tiles.forEach((tile, index) => {
			const rect = rects[index];
			if (rect) drawTile(context, tile, rect, labels[index], colors);
		});
	}

	function hit(event: PointerEvent | MouseEvent) {
		const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const [x, y] = [event.clientX - bounds.left, event.clientY - bounds.top];
		const index = rects.findIndex((rect) => rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h);
		return index < 0 ? null : tiles[index];
	}
</script>

<div bind:this={host} bind:clientWidth={width} class="map">
	<canvas
		bind:this={canvas}
		style:width="{width}px"
		style:height="{HEIGHT}px"
		aria-label={t('disks-space-map')}
		onpointermove={(event) => onhover(hit(event)?.key ?? null)}
		onpointerleave={() => onhover(null)}
		onclick={(event) => {
			const tile = hit(event);
			if (tile) onopen(tile);
		}}
	></canvas>
</div>

<style>
	.map {
		height: 300px;
		overflow: hidden;
		border-radius: 18px;
	}

	canvas {
		display: block;
	}
</style>
