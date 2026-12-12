<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import type { Tint } from '#lib/panels/registry.js';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import IconTile from '#lib/components/tiles/IconTile.svelte';

	interface Props {
		title: string;
		detail?: string | null;
		icon?: Component;
		tint?: Tint;
		leading?: Snippet;
		trailing?: Snippet;
		children?: Snippet;
	}

	let { title, detail, icon, tint = 'system', leading, trailing, children }: Props = $props();
</script>

<Hero class="flex flex-col gap-4 p-[22px]!">
	<div class="flex items-center gap-4">
		{#if leading}
			{@render leading()}
		{:else if icon}
			<IconTile {icon} {tint} size={52} />
		{/if}
		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate text-[20px] font-semibold tracking-[-0.01em]">{title}</span>
			{#if detail}
				<span class="line-clamp-2 text-[13.5px] text-[var(--text-muted)]">{detail}</span>
			{/if}
		</div>
		{@render trailing?.()}
	</div>
	{@render children?.()}
</Hero>
