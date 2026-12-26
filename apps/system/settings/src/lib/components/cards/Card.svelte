<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import ChevronRight from '@luft/symbols/icons/chevron-right';

	interface Props {
		title?: string;
		icon?: Component;
		span?: number;
		alert?: boolean;
		onclick?: () => void;
		action?: Snippet;
		children?: Snippet;
	}

	let { title, icon: Icon, span = 3, alert = false, onclick, action, children }: Props = $props();
</script>

<div class={['card', { opens: onclick }]} style:--span={span}>
	{#if onclick}
		<button type="button" class="hit" aria-label={title} {onclick}></button>
	{/if}
	{#if title || action}
		<div class={['caption', { alert }]}>
			{#if Icon}<Icon size={15} />{/if}
			<span class="flex-1 truncate">{title}</span>
			{@render action?.()}
			{#if onclick}<ChevronRight size={14} class="chevron" />{/if}
		</div>
	{/if}
	{@render children?.()}
</div>

<style>
	.card {
		position: relative;
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 10px;
		padding: 16px 18px 17px;
		border-radius: 22px;
		background: var(--card);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.opens:has(> .hit:hover) {
		background: var(--card-hover);
	}

	.hit {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		outline-offset: -2px;
	}

	.opens > :global(:not(.hit)) {
		position: relative;
		pointer-events: none;
	}

	.opens :global(:is(button:not(.hit), a, input, [role='switch'], [role='radio'])) {
		pointer-events: auto;
	}

	.caption {
		display: flex;
		min-height: 20px;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--text-muted);
	}

	.caption.alert {
		color: var(--danger);
	}

	.caption :global(.chevron) {
		flex: none;
	}

	.opens:has(> .hit:hover) .caption :global(.chevron) {
		color: var(--text);
	}
</style>
