<script lang="ts">
	import type { Component } from 'svelte';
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
	}

	let { icon, tint, title, detail, link, level = null }: Props = $props();
</script>

<button type="button" class="card" onclick={() => app.open(link)}>
	<IconTile {icon} {tint} size={32} />
	{#if level !== null}
		<span class="level" aria-hidden="true">
			<i style:width="{Math.min(Math.max(level, 0), 1) * 100}%" style:background="var(--tint-{tint})"></i>
		</span>
	{/if}
	<span class="flex max-w-full min-w-0 flex-col gap-px">
		<span class="truncate text-[17px] font-semibold tracking-[-0.01em]">{title}</span>
		{#if detail}
			<span class="truncate text-[13px] text-[var(--text-muted)]">{detail}</span>
		{/if}
	</span>
</button>

<style>
	.card {
		position: relative;
		display: flex;
		min-width: 0;
		height: 148px;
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

	.card > :global(:first-child) {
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
		border-radius: 999px;
	}
</style>
