<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		action?: Snippet;
		children: Snippet;
	}

	let { title, action, children }: Props = $props();
</script>

<section class="flex flex-col gap-2.5">
	<div class="flex min-h-8 items-center gap-2 pr-1 pl-2">
		<h2 class="flex-1 truncate text-[15px] font-semibold">{title}</h2>
		{@render action?.()}
	</div>
	{@render children()}
</section>
