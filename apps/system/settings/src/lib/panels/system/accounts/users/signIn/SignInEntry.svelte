<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	interface Props {
		icon: Component;
		title: string;
		detail?: string;
		children: Snippet;
		below?: Snippet;
	}

	let { icon: Icon, title, detail, children, below }: Props = $props();
</script>

<div class="flex flex-col gap-1.5">
	<div class="flex min-h-8 min-w-0 items-center gap-2.5">
		<span class="grid size-8 flex-none place-items-center rounded-full bg-[var(--control)] text-[var(--text-soft)]"><Icon size={15} /></span>
		<span class="flex min-w-0 flex-1 flex-col">
			<span class="truncate text-[13.5px]">{title}</span>
			{#if detail}<span class="truncate text-[12px] text-[var(--danger)]">{detail}</span>{/if}
		</span>
		{@render children()}
	</div>
	{@render below?.()}
</div>
