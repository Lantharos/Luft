<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import ChevronRight from '@luft/symbols/icons/chevron-right';
	import { revealContents } from '../motion/reveal';
	import { itemsOf, moveFocus } from './navigation';
	import { besideItem, type PointPlacement } from './placement';
	import { topLayer } from './topLayer';

	interface Props {
		label: Snippet;
		onopen?: () => void;
		children: Snippet;
	}

	let { label, onopen, children }: Props = $props();

	const OPEN_DELAY = 120;
	const CLOSE_DELAY = 220;

	let trigger = $state<HTMLButtonElement>();
	let open = $state(false);
	let focusFirst = false;
	let placement = $state<PointPlacement | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function settle(next: boolean, delay: number) {
		clearTimeout(timer);
		timer = setTimeout(() => (open = next), delay);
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

	function place(panel: HTMLElement) {
		placement = besideItem(trigger!.getBoundingClientRect(), { width: panel.offsetWidth, height: panel.offsetHeight });
		untrack(() => onopen?.());
		if (focusFirst) itemsOf(panel)[0]?.focus();
		return () => (placement = null);
	}

	$effect(() => () => clearTimeout(timer));
</script>

<div class="flex flex-col" role="none" onpointerenter={hover} onpointerleave={() => settle(false, CLOSE_DELAY)}>
	<button
		bind:this={trigger}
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
			{@attach topLayer}
			{@attach place}
			{@attach revealContents}
			class="menu-panel"
			class:placed={placement}
			style:left="{placement?.left ?? 0}px"
			style:top="{placement?.top ?? 0}px"
			style:transform-origin={placement?.origin}
			role="menu"
			tabindex="-1"
			onkeydown={navigate}
		>
			{@render children()}
		</div>
	{/if}
</div>
