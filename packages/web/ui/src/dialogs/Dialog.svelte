<script lang="ts" module>
	const open: symbol[] = [];
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { topLayer } from '../menus/topLayer';
	import { revealContents } from '../motion/reveal';
	import { dialog, fade } from '../motion/transitions';
	import { dialogWindow } from './window';

	interface Props {
		title: string;
		description?: string;
		wide?: boolean;
		onclose: () => void;
		children?: Snippet;
		actions: Snippet;
	}

	let { title, description, wide = false, onclose, children, actions }: Props = $props();

	const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

	const self = Symbol();
	const fitting = dialogWindow();
	const still = () => ({ duration: 0 });
	const backdrop = fitting ? still : fade;
	const appear = fitting ? still : dialog;

	let panel = $state<HTMLDivElement>();
	let actionBar = $state<HTMLDivElement>();

	$effect(() => {
		open.push(self);
		return () => void open.splice(open.indexOf(self), 1);
	});

	$effect(() => {
		const previous = document.activeElement as HTMLElement | null;
		(actionBar?.querySelector<HTMLElement>('[data-autofocus]') ?? actionBar?.querySelector<HTMLElement>('.primary:not(:disabled)') ?? panel)?.focus();
		return () => previous?.focus();
	});

	$effect(() => {
		if (!fitting || !panel) return;
		const fitted = panel;
		const observer = new ResizeObserver(() => fitting.fit(fitted.offsetWidth, fitted.offsetHeight));
		observer.observe(fitted);
		return () => observer.disconnect();
	});

	function trap(event: KeyboardEvent) {
		if (event.key !== 'Tab' || !panel) return;
		const focusable = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
		if (!focusable.length) return event.preventDefault();
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const active = document.activeElement;
		if (event.shiftKey && (active === first || active === panel)) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && active === last) {
			event.preventDefault();
			first.focus();
		}
	}
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && open.at(-1) === self && onclose()} />

<div
	{@attach topLayer}
	class={['overlay', { windowed: !!fitting }]}
	role="presentation"
	onpointerdown={(event) => event.target === event.currentTarget && onclose()}
	in:backdrop
	out:backdrop
>
	<div bind:this={panel} class={['dialog', { wide }]} role="dialog" aria-modal="true" aria-label={title} tabindex="-1" onkeydown={trap} {@attach revealContents} in:appear out:appear>
		<div class={['flex flex-col gap-1.5', fitting && 'drag-region']}>
			<h2 class="text-[17px] font-semibold">{title}</h2>
			{#if description}
				<p class="text-[13px] leading-relaxed text-[var(--text-muted)]">{description}</p>
			{/if}
		</div>
		{#if children}
			<div class="body">{@render children()}</div>
		{/if}
		<div bind:this={actionBar} class="flex justify-end gap-2">{@render actions()}</div>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		width: auto;
		height: auto;
		margin: 0;
		border: 0;
		padding: 0;
		color: inherit;
		display: grid;
		place-items: center;
		background: rgba(8, 8, 7, 0.45);
		border-radius: var(--window-radius);
	}

	.dialog {
		display: flex;
		width: min(420px, calc(100vw - 48px));
		max-height: calc(100vh - 48px);
		flex-direction: column;
		gap: 20px;
		padding: 22px;
		border-radius: 24px;
		background: var(--popover);
		box-shadow: 0 24px 64px var(--shadow-soft);
		outline: none;
	}

	.wide {
		width: min(560px, calc(100vw - 48px));
	}

	.windowed {
		overflow: hidden;
		background: none;
		border-radius: 0;
	}

	.windowed .dialog {
		width: 420px;
		max-height: 640px;
		border-radius: var(--window-radius);
		box-shadow: none;
	}

	.windowed .wide {
		width: 560px;
	}

	.body {
		display: flex;
		min-height: 0;
		flex-direction: column;
		gap: 12px;
		margin: -20px -22px;
		padding: 20px 22px;
		overflow-x: hidden;
		overflow-y: auto;
	}
</style>
