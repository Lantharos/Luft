<script lang="ts">
	import type { Snippet } from 'svelte';
	import { revealContents } from '../motion/reveal';
	import { menu } from '../motion/transitions';
	import { moveFocus } from './navigation';
	import { atPoint, type Point, type PointPlacement } from './placement';
	import { topLayer } from './topLayer';

	interface Props {
		at: Point;
		onclose: () => void;
		children: Snippet;
	}

	let { at, onclose, children }: Props = $props();

	let placement = $state<PointPlacement | null>(null);
	let element = $state<HTMLElement>();

	function closeOutside(event: PointerEvent) {
		if (!element?.contains(event.target as Node)) onclose();
	}

	function closeOnEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopImmediatePropagation();
		onclose();
	}

	function place(menu: HTMLElement) {
		placement = atPoint(at, { width: menu.offsetWidth, height: menu.offsetHeight });
	}

	$effect(() => {
		if (!placement || !element) return;
		const menu = element;
		const opener = document.activeElement as HTMLElement | null;
		menu.focus();
		return () => {
			const focused = document.activeElement;
			if (focused === document.body || menu.contains(focused)) opener?.focus();
		};
	});

	function navigate(event: KeyboardEvent & { currentTarget: HTMLElement }) {
		if (event.key === 'Tab') {
			event.preventDefault();
			return onclose();
		}
		moveFocus(event, event.currentTarget);
	}

	const stop = (event: Event) => event.stopPropagation();
</script>

<svelte:window onblur={onclose} onresize={onclose} onpointerdowncapture={closeOutside} onkeydowncapture={closeOnEscape} />

<div
	bind:this={element}
	{@attach topLayer}
	{@attach place}
	{@attach revealContents}
	class={['menu-panel', { placed: placement }]}
	style:left="{placement?.left ?? at.x}px"
	style:top="{placement?.top ?? at.y}px"
	style:transform-origin={placement?.origin ?? 'top left'}
	role="menu"
	tabindex="-1"
	onkeydown={navigate}
	onclick={stop}
	onpointerdown={stop}
	oncontextmenu={stop}
	out:menu
>
	{@render children()}
</div>
