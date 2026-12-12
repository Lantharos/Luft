<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="dash">{@render children()}</div>

<style>
	.dash {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.dash > :global(*) {
		flex: var(--span, 3) var(--span, 3) calc((100% - 40px) * var(--span, 3) / 6 + (var(--span, 3) - 1) * 8px);
		min-width: 0;
	}
</style>
