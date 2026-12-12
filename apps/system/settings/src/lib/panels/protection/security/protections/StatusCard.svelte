<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import Card from '#lib/components/cards/Card.svelte';

	interface Props {
		title: string;
		icon: Component;
		detail?: string;
		span?: number;
		alert?: boolean;
		error?: string;
		onclick?: () => void;
		children?: Snippet;
	}

	let { title, icon, detail, span = 2, alert = false, error = '', onclick, children }: Props = $props();
</script>

<Card {title} {icon} {span} {alert} {onclick}>
	{#if detail}
		<span class="text-[13.5px] text-[var(--text-soft)]">{detail}</span>
	{/if}
	{#if error}
		<span class="text-[12.5px] text-[var(--danger)]">{error}</span>
	{/if}
	{#if children}
		<div class="mt-auto flex flex-wrap gap-2">{@render children()}</div>
	{/if}
</Card>
