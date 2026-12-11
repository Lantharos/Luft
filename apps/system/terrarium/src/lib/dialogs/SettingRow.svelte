<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		children: Snippet;
	}

	let { label, children }: Props = $props();
</script>

<div class="row">
	<span class="flex-1 text-[var(--text-soft)]">{label}</span>
	{@render children()}
</div>

<style>
	.row {
		display: flex;
		min-height: 50px;
		align-items: center;
		gap: 14px;
		border-top: 1px solid var(--hairline);
	}

	.row:first-child {
		border-top: 0;
	}
</style>
