<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		invalid?: boolean;
		children: Snippet;
	}

	let { label, invalid = false, children }: Props = $props();
</script>

<div class="flex min-h-9 items-center gap-3">
	<span class={['min-w-0 flex-1 truncate text-[14px] font-medium', { 'text-[var(--danger)]': invalid }]}>{label}</span>
	<div class="flex w-[58%] flex-none items-center justify-end gap-1">{@render children()}</div>
</div>
