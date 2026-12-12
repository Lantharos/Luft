<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="fields">{@render children()}</div>

<style>
	.fields {
		display: flex;
		flex-direction: column;
		margin-inline: -16px;
	}

	.fields > :global(* + *) {
		box-shadow: inset 0 1px 0 var(--hairline);
	}
</style>
