<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import ChevronRight from '@luft/symbols/icons/chevron-right';
	import { revealContents } from '../motion/reveal';
	import { itemsOf, moveFocus } from './navigation';
	import { besideItem, type Point, type PointPlacement } from './placement';
	import { topLayer } from './topLayer';

	interface Props {
		label: Snippet;
		onopen?: () => void;
		children: Snippet;
	}

	let { label, onopen, children }: Props = $props();

	const OPEN_DELAY = 120;
	const CLOSE_DELAY = 150;

	let trigger = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	let last: Point | undefined;
	let crossing: ((event: PointerEvent) => void) | undefined;
	let open = $state(false);
	let focusFirst = false;
	let placement = $state<PointPlacement | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function stopCrossing() {
		if (crossing) window.removeEventListener('pointermove', crossing);
		crossing = undefined;
		last = undefined;
	}

	function leave(event: PointerEvent) {
		clearTimeout(timer);
		if (!open) return;
		settle(false, CLOSE_DELAY);
		if (!last || !panel) return;
		const { x, y } = last;
		const bounds = panel.getBoundingClientRect();
		const edge = bounds.left > x ? bounds.left : bounds.right;
		let previous = x;
		crossing = ({ clientX, clientY }) => {
			const progress = (clientX - x) / (edge - x);
			const ray = (end: number) => y + progress * (end - y);
			if (progress < 0 || progress > 1 || (clientX - previous) * (edge - x) < 0 ||
				clientY < ray(bounds.top - 6) - 2 || clientY > ray(bounds.bottom + 6) + 2) {
				stopCrossing();
				return settle(false, CLOSE_DELAY);
			}
			if (clientX !== previous) settle(false, 280);
			previous = clientX;
		};
		window.addEventListener('pointermove', crossing);
		crossing(event);
	}

	function settle(next: boolean, delay: number) {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (!next) stopCrossing();
			open = next;
		}, delay);
	}

	function show(withKeyboard: boolean) {
		clearTimeout(timer);
		focusFirst = withKeyboard;
		open = true;
	}

	function hide() {
		clearTimeout(timer);
		open = false;
		trigger!.focus();
	}

	function hover() {
		stopCrossing();
		if (open) clearTimeout(timer);
		else settle(true, OPEN_DELAY);
	}

	function openWithKeyboard(event: KeyboardEvent) {
		if (event.key !== 'ArrowRight') return;
		event.preventDefault();
		event.stopPropagation();
		show(true);
	}

	function navigate(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			event.stopPropagation();
			return hide();
		}
		moveFocus(event, event.currentTarget);
	}

	function place(element: HTMLElement) {
		function position() {
			placement = besideItem(trigger!.getBoundingClientRect(), { width: element.offsetWidth, height: element.offsetHeight });
			if (focusFirst) {
				const first = itemsOf(element)[0];
				if (first) {
					first.focus();
					focusFirst = false;
				}
			}
		}
		untrack(() => onopen?.());
		position();
		const observer = new ResizeObserver(position);
		observer.observe(element);
		return () => {
			observer.disconnect();
			stopCrossing();
			placement = null;
		};
	}

	$effect(() => () => clearTimeout(timer));
</script>

<div class="flex flex-col" role="none" onpointerenter={hover} onpointerleave={leave}>
	<button
		bind:this={trigger}
		onpointermove={(event) => (last = { x: event.clientX, y: event.clientY })}
		type="button"
		role="menuitem"
		class="menu-item"
		aria-haspopup="menu"
		aria-expanded={open}
		onclick={(event) => show(event.detail === 0)}
		onkeydown={openWithKeyboard}
	>
		{@render label()}
		<ChevronRight size={14} class="ml-auto text-[var(--text-muted)]" />
	</button>
	{#if open}
		<div
			bind:this={panel}
			{@attach topLayer}
			{@attach place}
			{@attach revealContents}
			class={['menu-panel', { placed: placement }]}
			style:left="{placement?.left ?? 0}px"
			style:top="{placement?.top ?? 0}px"
			style:transform-origin={placement?.origin}
			role="menu"
			tabindex="-1"
			onpointerenter={stopCrossing}
			onkeydown={navigate}
		>
			{@render children()}
		</div>
	{/if}
</div>
