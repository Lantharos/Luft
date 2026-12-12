<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children }: { title?: string; children: Snippet } = $props();
</script>

<section class="flex flex-col gap-2.5">
	{#if title}
		<h2 class="truncate px-2 text-[15px] font-semibold">{title}</h2>
	{/if}
	<div class="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">{@render children()}</div>
</section>
