<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';

	let { class: classes, children }: { class?: ClassValue; children: Snippet } = $props();
</script>

<div class={['hero', classes]}>{@render children()}</div>

<style>
	.hero {
		position: relative;
		overflow: hidden;
		padding: 20px;
		border-radius: 22px;
		background: var(--card);
	}
</style>
