<script lang="ts">
	import { t } from '@luft/i18n';
	import { tooltip } from '@luft/ui';
	import { edgeOf, isVerticalEdge, type Box, type Look } from '@luft/ui/taskbar';
	import type { App } from '#lib/bindings.js';
	import GradientBlur from '../GradientBlur.svelte';
	import type { Arranging, Grip, ShownIsland } from './arranging.svelte';
	import type { PreviewMetrics } from './metrics';
	import PreviewElement from './PreviewElement.svelte';

	interface Props {
		island: ShownIsland;
		grip: { island: ShownIsland['spot'] };
		separate: boolean;
		selected: boolean;
		look: Look;
		style: string;
		metrics: PreviewMetrics;
		apps: App[];
		arranging: Arranging;
		label: (element: string) => string;
		onmeasure: (width: number, height: number) => void;
	}

	let { island, grip, separate, selected, look, style, metrics, apps, arranging, label, onmeasure }: Props = $props();

	let edge = $derived(edgeOf(island.spot));
	let vertical = $derived(isVerticalEdge(edge));
	let lifted = $derived(!!arranging.grip && 'island' in arranging.grip && arranging.grip.island === grip.island);

	const isGhost = (held: Grip | null, element: string) => !!held && 'element' in held && held.element === element;

	function boxIn(node: Element): Box {
		const box = node.getBoundingClientRect();
		const origin = node.closest('[role="application"]')!.getBoundingClientRect();
		return { x: box.left - origin.left, y: box.top - origin.top, width: box.width, height: box.height };
	}

	function measure(node: HTMLElement) {
		const observer = new ResizeObserver(() => onmeasure(node.offsetWidth, node.offsetHeight));
		observer.observe(node);
		return () => observer.disconnect();
	}
</script>

<div
	class={['island', { separate, vertical, lifted, selected: selected && separate, dragging: arranging.dragging }]}
	data-spot={island.spot}
	{style}
	style:left="{lifted ? arranging.pointer.x - arranging.offset.x : island.box.x}px"
	style:top="{lifted ? arranging.pointer.y - arranging.offset.y : island.box.y}px"
	style:width={vertical ? `${island.box.width}px` : null}
	style:height={vertical ? null : `${island.box.height}px`}
	{@attach measure}
>
	{#if separate && look === 'gradient-blur'}<GradientBlur {edge} />{/if}
	{#each island.elements as element (element)}
		<button
			type="button"
			class={['element', { ghost: isGhost(arranging.grip, element) }]}
			data-element={element}
			aria-label={label(element)}
			{@attach tooltip(label(element))}
			onpointerdown={(event) => arranging.press(event, { element }, edge, boxIn(event.currentTarget))}
			onkeydown={(event) => arranging.key(event, { element })}
		>
			<PreviewElement id={element} {vertical} {apps} {metrics} />
		</button>
	{/each}
	<button
		type="button"
		class="handle {edge}"
		aria-label={t('settings-taskbar-island', { parts: island.elements.map(label).join(', ') })}
		{@attach tooltip(t('settings-taskbar-island-move'))}
		onpointerdown={(event) => arranging.press(event, grip, edge, island.box)}
		onkeydown={(event) => arranging.key(event, grip)}
	></button>
</div>

<style>
	.island {
		position: absolute;
		display: flex;
		box-sizing: border-box;
		align-items: center;
		justify-content: center;
		gap: 2px;
		pointer-events: auto;
		transition:
			left var(--spring-snappy-duration) var(--spring-snappy),
			top var(--spring-snappy-duration) var(--spring-snappy),
			width var(--spring-snappy-duration) var(--spring-snappy),
			height var(--spring-snappy-duration) var(--spring-snappy),
			border-radius var(--spring-snappy-duration) var(--spring-snappy);
	}

	.selected::before {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 2px white;
		content: '';
		pointer-events: none;
	}

	.island:not(.vertical) {
		width: max-content;
	}

	.island.vertical {
		height: max-content;
		flex-direction: column;
	}

	.island.separate {
		isolation: isolate;
		padding: var(--pad);
		border-radius: var(--radius);
		background: var(--surface);
		backdrop-filter: var(--backdrop);
	}

	.island.lifted {
		z-index: 2;
		transition: none;
		scale: 1.04;
	}

	.element {
		display: flex;
		border-radius: 8px;
		cursor: grab;
		transition: opacity var(--motion-tap) var(--ease-decelerate);
	}

	.element:focus-visible,
	.handle:focus-visible {
		outline: 2px solid white;
		outline-offset: 1px;
	}

	.element.ghost {
		opacity: 0.35;
	}

	.handle {
		position: absolute;
		width: 22px;
		height: 12px;
		cursor: grab;
		opacity: 0;
		transition: opacity var(--motion-tap) var(--ease-decelerate);
	}

	.handle::after {
		position: absolute;
		inset: 4px 3px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.8);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
		content: '';
	}

	.island:hover .handle,
	.handle:focus-visible,
	.dragging .handle {
		opacity: 1;
	}

	.handle.bottom {
		bottom: 100%;
		left: calc(50% - 11px);
	}

	.handle.top {
		top: 100%;
		left: calc(50% - 11px);
	}

	.handle.left,
	.handle.right {
		top: calc(50% - 11px);
		width: 12px;
		height: 22px;
	}

	.handle.left {
		left: 100%;
	}

	.handle.right {
		right: 100%;
	}

	.handle.left::after,
	.handle.right::after {
		inset: 3px 4px;
	}
</style>
