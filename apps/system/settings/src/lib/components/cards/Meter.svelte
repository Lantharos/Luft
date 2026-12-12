<script lang="ts">
	let { level }: { level: number } = $props();
</script>

<span class="meter" aria-hidden="true"><i style:width="{Math.min(Math.max(level, 0), 1) * 100}%"></i></span>

<style>
	.meter {
		display: flex;
		height: 8px;
		flex: none;
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--control-hover);
	}

	i {
		height: 100%;
		border-radius: inherit;
		background: var(--accent);
		transition: width var(--spring-smooth-duration) var(--spring-smooth);
	}
</style>
