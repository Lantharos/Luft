<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import IconTile from '#lib/components/tiles/IconTile.svelte';
	import type { Tint } from '#lib/panels/registry.js';
	import { app } from '#lib/state/app.svelte.js';

	interface Props {
		icon: Component;
		tint: Tint;
		title: string;
		detail?: string | null;
		link: string;
		level?: number | null;
		picture?: string | null;
		size?: 'small' | 'wide' | 'large';
		children?: Snippet;
	}

	let { icon, tint, title, detail, link, level = null, picture = null, size = 'small', children }: Props = $props();
</script>

<button type="button" class={['card', size, picture && 'pictured']} onclick={() => app.open(link)}>
	{#if picture}
		<img class="picture" src={picture} alt="" />
	{/if}
	<span class="top"><IconTile {icon} {tint} size={32} /></span>
	{#if children}
		<span class="visual">{@render children()}</span>
	{/if}
	{#if level !== null}
		<span class="level" aria-hidden="true">
			<i style:width="{Math.min(Math.max(level, 0), 1) * 100}%"></i>
		</span>
	{/if}
	<span class="flex max-w-full min-w-0 flex-col gap-px">
		<span class="truncate text-[17px] font-semibold tracking-[-0.01em]">{title}</span>
		{#if detail}
			<span class="detail truncate text-[13px]">{detail}</span>
		{/if}
	</span>
</button>

<style>
	.card {
		position: relative;
		display: flex;
		min-width: 0;
		height: 100%;
		min-height: 148px;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		overflow: hidden;
		padding: 16px 18px 17px;
		border-radius: 22px;
		background: var(--card);
		text-align: left;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.card:hover {
		background: var(--card-hover);
	}

	.card > :global(*) {
		position: relative;
	}

	.card > .picture {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: filter var(--motion-tap) var(--ease-decelerate);
	}

	.card.pictured:hover > .picture {
		filter: brightness(1.08);
	}

	.detail {
		color: var(--text-muted);
	}

	.pictured {
		color: #fff;
		text-shadow: 0 1px 6px rgba(0, 0, 0, 0.45);
	}

	.pictured .detail {
		color: rgba(255, 255, 255, 0.82);
	}

	.wide {
		grid-column: span 2;
	}

	.large {
		grid-row: span 2;
		grid-column: span 2;
	}

	.visual {
		display: flex;
		min-height: 0;
		flex: 1;
		align-self: stretch;
	}

	.visual > :global(svg) {
		height: 100%;
	}

	.top {
		display: flex;
		margin-bottom: auto;
	}

	.level {
		display: flex;
		align-self: stretch;
		height: 8px;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 999px;
		background: var(--control-hover);
	}

	.level i {
		height: 100%;
		background: var(--accent);
		border-radius: 999px;
	}
</style>
