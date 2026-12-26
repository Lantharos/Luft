<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	interface Props {
		title: string;
		icon?: Component;
		span?: number;
		children: Snippet;
	}

	let { title, icon: Icon, span = 3, children }: Props = $props();
</script>

<div class={['control', { plain: !Icon }]} style:--span={span}>
	{#if Icon}<span class="glyph"><Icon size={16} /></span>{/if}
	<span class="min-w-0 flex-1 truncate">{title}</span>
	{@render children()}
</div>

<style>
	.control {
		display: flex;
		min-width: 0;
		min-height: 60px;
		align-items: center;
		gap: 12px;
		padding: 10px 12px 10px 14px;
		border-radius: 18px;
		background: var(--card);
		font-size: 14px;
	}

	.plain {
		padding-left: 18px;
	}

	.glyph {
		display: grid;
		width: 32px;
		height: 32px;
		flex: none;
		place-items: center;
		border-radius: 50%;
		background: var(--control);
		color: var(--text-soft);
	}
</style>
