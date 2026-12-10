<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import TintedIcon from '#lib/components/tiles/TintedIcon.svelte';
	import type { Tint } from '#lib/panels/registry.js';
	import { app } from '#lib/state/app.svelte.js';

	interface Props {
		icon: Component;
		tint: Tint;
		title: string;
		detail?: string | null;
		link: string;
		corner?: Snippet;
		middle?: Snippet;
	}

	let { icon, tint, title, detail, link, corner, middle }: Props = $props();
</script>

<button type="button" class="card" onclick={() => app.open(link)}>
	<TintedIcon {icon} {tint} size={24} />
	{#if corner}
		<span class="corner">{@render corner()}</span>
	{/if}
	{#if middle}
		<span class="middle">{@render middle()}</span>
	{/if}
	<span class="flex min-w-0 flex-col gap-px">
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
		height: 196px;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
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

	.corner {
		position: absolute;
		top: 18px;
		right: 18px;
		display: flex;
	}

	.middle {
		position: absolute;
		top: 50%;
		right: 18px;
		left: 18px;
		translate: 0 -50%;
	}
</style>
