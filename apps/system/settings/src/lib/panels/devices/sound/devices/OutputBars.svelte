<script lang="ts">
	let { levels }: { levels: number[] } = $props();
</script>

<div class="bars" aria-hidden="true">
	{#each levels as level, index (index)}
		<i style:transform="scaleY({0.12 + level * 0.88})"></i>
	{/each}
</div>

<style>
	.bars {
		display: flex;
		height: 26px;
		align-items: flex-end;
		gap: 4px;
	}

	i {
		height: 100%;
		flex: 1;
		transform-origin: bottom;
		border-radius: 2px;
		background: var(--accent);
		opacity: 0.85;
	}
</style>
