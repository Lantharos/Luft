<script lang="ts">
	import { t } from '@luft/i18n';
	import {
		edgeOf,
		edgesIn,
		isVerticalEdge,
		layBars,
		mainEdge,
		marginOf,
		presentIn,
		sizeOf,
		spotTargets,
		type Arrangement,
		type Edge,
		type Layout,
		type Spot
	} from '@luft/ui/taskbar';
	import type { App } from '#lib/bindings.js';
	import type { GlassStyle } from '../../glass/glass';
	import { paintFor } from '../paint';
	import { Arranging, type ShownIsland } from './arranging.svelte';
	import { barStyle, insetOf, metricsAt, paintStyle } from './metrics';
	import PreviewBand from './PreviewBand.svelte';
	import PreviewCorner from './PreviewCorner.svelte';
	import PreviewElement from './PreviewElement.svelte';
	import PreviewIsland from './PreviewIsland.svelte';

	interface Props {
		wallpaper: string | null;
		apps: App[];
		layout: Layout;
		selected: Edge;
		material: GlassStyle;
		frost: number;
		shown: boolean;
		present: (element: string) => boolean;
		label: (element: string) => string;
		onselect: (edge: Edge) => void;
		onarrange: (layout: Layout) => void;
	}

	let { wallpaper, apps, layout, selected, material, frost, shown, present, label, onselect, onarrange }: Props = $props();

	const TARGET_BUTTONS = 3;

	let width = $state(0);
	let height = $state(0);
	let screen = $state<HTMLDivElement>();
	let natural = $state<Record<string, { width: number; height: number }>>({});

	const arranging = new Arranging({
		layout: () => layout,
		islands: () => bars.flatMap((bar) => bar.islands),
		targets: () => targets,
		screen: () => screen!,
		middles,
		select: (edge) => onselect(edge),
		save: (next) => onarrange(next)
	});

	let stored: Arrangement = $derived(presentIn(layout.arrangement, present));
	let current: Layout = $derived(arranging.draft ?? layout);
	let visible: Arrangement = $derived(presentIn(current.arrangement, present));
	let several = $derived(edgesIn(visible).length > 1);
	let frames = $derived(
		edgesIn(visible).map((edge) => {
			const { shape, look, autoHide } = current.bars[edge];
			const metrics = metricsAt(sizeOf(current.bars, visible, edge));
			return {
				edge,
				shape,
				look,
				metrics,
				hides: autoHide !== 'never',
				hidden: autoHide === 'always',
				thickness: metrics.height,
				margin: marginOf(shape),
				inset: insetOf(metrics, shape),
				style: barStyle(metrics, paintFor(look, material, frost))
			};
		})
	);
	let laid = $derived(
		layBars(
			visible.map(({ spot, elements }) => ({ spot, length: lengthOf(elements, isVerticalEdge(edgeOf(spot))) })),
			frames,
			{ width, height }
		)
	);
	let bars = $derived(
		frames.map((frame) => ({
			...frame,
			band: laid.bands.find(({ edge }) => edge === frame.edge),
			islands: visible
				.filter(({ spot }) => edgeOf(spot) === frame.edge)
				.map((island): ShownIsland => ({ ...island, box: laid.islands.find(({ spot }) => spot === island.spot)! }))
		}))
	);
	let carried = $derived(arranging.grip && 'element' in arranging.grip ? arranging.grip.element : null);
	let carrier = $derived(bars.find(({ islands }) => islands.some(({ elements }) => elements.includes(carried ?? ''))));
	let targets = $derived(spotTargets(metricsAt(layout.bars[selected].size).height, marginOf('separate'), metricsAt(layout.bars[selected].size).height * TARGET_BUTTONS, { width, height }));

	const keyOf = (elements: string[]) => elements.join(' ');

	function lengthOf(elements: string[], vertical: boolean) {
		const size = natural[keyOf(elements)];
		return size ? (vertical ? size.height : size.width) : 0;
	}

	function measured(elements: string[], width: number, height: number) {
		const key = keyOf(elements);
		if (natural[key]?.width !== width || natural[key]?.height !== height) natural[key] = { width, height };
	}

	function middles(spot: Spot) {
		const origin = screen!.getBoundingClientRect();
		const vertical = isVerticalEdge(edgeOf(spot));
		return [...screen!.querySelectorAll<HTMLElement>(`[data-spot="${spot}"] [data-element]`)].map((child) => {
			const box = child.getBoundingClientRect();
			return { element: child.dataset.element!, middle: vertical ? box.top - origin.top + box.height / 2 : box.left - origin.left + box.width / 2 };
		});
	}

	const gripOf = ({ spot, elements }: ShownIsland) => ({ island: stored.find((island) => island.elements.includes(elements[0]))?.spot ?? spot });
</script>

<div
	class={['screen', { dragging: arranging.dragging }]}
	role="application"
	aria-label={t('settings-taskbar-preview')}
	bind:this={screen}
	bind:clientWidth={width}
	bind:clientHeight={height}
	onpointermove={(event) => arranging.move(event)}
	onpointerup={() => arranging.release()}
	onpointercancel={() => arranging.cancel()}
	style:--dot="var(--ink)"
	style:--focused-dot="var(--accent)"
	style:--icon-halo="drop-shadow(0 1px 1px #0003)"
	style:--status-icon-halo="drop-shadow(0 1px 1px #0002)"
	style:--status-text-halo="0 1px 1px #0002"
>
	{#if wallpaper}
		<img src={wallpaper} alt="" decoding="async" />
	{/if}

	{#if arranging.grip && !('bar' in arranging.grip)}
		{#each targets as target (target.spot)}
			<span
				class={['target', { aimed: arranging.aimed === target.spot }]}
				style:left="{target.x}px"
				style:top="{target.y}px"
				style:width="{target.width}px"
				style:height="{target.height}px"
			></span>
		{/each}
	{/if}

	{#each bars as bar (bar.edge)}
		{const marked = $derived(several && shown && bar.edge === selected && !arranging.dragging)}
		<div class={['taskbar', bar.edge, { gone: !shown, hides: bar.hidden && !arranging.dragging }]}>
			{#if bar.band}
				<PreviewBand
					edge={bar.edge}
					box={bar.band}
					shape={bar.shape}
					look={bar.look}
					style={bar.style}
					selected={marked}
					onpress={(event, box) => arranging.press(event, { bar: bar.edge }, bar.edge, box)}
				/>
			{/if}
			{#each bar.islands as island (keyOf(island.elements))}
				<PreviewIsland
					{island}
					grip={gripOf(island)}
					separate={!bar.band}
					selected={marked}
					look={bar.look}
					style={bar.style}
					metrics={bar.metrics}
					{apps}
					{arranging}
					{label}
					onmeasure={(width, height) => measured(island.elements, width, height)}
				/>
			{/each}
		</div>
	{/each}

	{#if carried && carrier}
		<div class="carried" style={carrier.style} style:left="{arranging.pointer.x - arranging.offset.x}px" style:top="{arranging.pointer.y - arranging.offset.y}px">
			<PreviewElement id={carried} vertical={false} {apps} metrics={carrier.metrics} />
		</div>
	{/if}

	<PreviewCorner edge={mainEdge(visible)} shown={!shown} start={present('gust')} style={paintStyle(paintFor('glass', material, frost))} />
</div>

<style>
	.screen {
		position: relative;
		overflow: hidden;
		aspect-ratio: 5 / 2;
		border-radius: 16px;
		clip-path: inset(0 round 16px);
		background: var(--control);
		touch-action: none;
		user-select: none;
	}

	:global(:root[data-corners='square']) .screen {
		clip-path: inset(0);
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.dragging,
	.dragging :global(*) {
		cursor: grabbing;
	}

	.bottom {
		--out-x: 0;
		--out-y: 1;
	}

	.top {
		--out-x: 0;
		--out-y: -1;
	}

	.left {
		--out-x: -1;
		--out-y: 0;
	}

	.right {
		--out-x: 1;
		--out-y: 0;
	}

	.target {
		position: absolute;
		border-radius: 999px;
		background: color-mix(in oklab, white 14%, transparent);
		transition:
			background-color var(--motion-tap) var(--ease-decelerate),
			scale var(--spring-snappy-duration) var(--spring-snappy);
	}

	.target.aimed {
		background: color-mix(in oklab, white 34%, transparent);
		scale: 1.06;
	}

	.taskbar {
		position: absolute;
		inset: 0;
		pointer-events: none;
		transition:
			opacity var(--motion-tap) var(--ease-decelerate),
			translate var(--spring-snappy-duration) var(--spring-snappy);
	}

	.taskbar.gone {
		opacity: 0;
		translate: calc(var(--out-x) * 24px) calc(var(--out-y) * 24px);
	}

	.taskbar.gone :global(*) {
		pointer-events: none;
	}

	.taskbar.hides {
		translate: calc(var(--out-x) * 48px) calc(var(--out-y) * 48px);
	}

	.screen:hover .taskbar.hides:not(.gone) {
		translate: none;
	}

	.carried {
		position: absolute;
		z-index: 3;
		display: flex;
		padding: var(--pad);
		border-radius: var(--radius);
		background: var(--surface);
		backdrop-filter: var(--backdrop);
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.3);
		pointer-events: none;
		scale: 1.08;
	}
</style>
