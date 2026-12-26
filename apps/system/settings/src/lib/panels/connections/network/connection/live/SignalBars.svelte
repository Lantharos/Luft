<script lang="ts">
	let { strength }: { strength: number } = $props();

	const STEPS = [10, 35, 60, 80];
</script>

<span class="bars" aria-hidden="true">
	{#each STEPS as step, index (step)}
		<i class={{ lit: strength >= step }} style:height="{30 + index * 23}%"></i>
	{/each}
</span>

<style>
	.bars {
		display: flex;
		height: 16px;
		align-items: flex-end;
		gap: 3px;
	}

	i {
		width: 4px;
		border-radius: 2px;
		background: var(--control-hover);
	}

	.lit {
		background: var(--accent);
	}
</style>
