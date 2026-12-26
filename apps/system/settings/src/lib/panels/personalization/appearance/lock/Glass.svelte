<script lang="ts">
	import type { Material } from './lock.svelte';
	let { picture, material, dark }: { picture: string | null; material: Material; dark: boolean } = $props();
</script>

<span class={['glass', material, { light: !dark }]} aria-hidden="true">
	{#if picture}
		<img src={picture} alt="" decoding="async" />
		{#if material === 'fluted'}
			<span class="ribs">
				{#each Array(56) as _, index (index)}<span></span>{/each}
			</span>
		{/if}
	{/if}
</span>

<style>
	.glass {
		container-type: size;
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--control);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.frosted img {
		transform: scale(1.28);
		filter: blur(6cqh) brightness(0.65);
	}
	.luca img {
		transform: scale(1.13);
		filter: blur(2.5cqh) saturate(1.35) brightness(0.78);
	}
	.maris img {
		transform: scale(1.2);
		filter: blur(4cqh) saturate(0.5) brightness(0.56);
	}
	.rina img {
		transform: scale(1.04);
		filter: blur(0.7cqh) saturate(1.1) brightness(0.94);
	}
	.fluted img {
		transform: scale(1.03);
		filter: blur(0.55cqh) brightness(0.45);
	}
	.ribs {
		position: absolute;
		inset: 0;
		display: flex;
	}
	.ribs span {
		flex: 1;
		box-shadow: inset 0.4cqw 0 0.2cqw -0.25cqw #fff2, inset -0.4cqw 0 0.2cqw -0.25cqw #0003;
	}
	.light.glass:not(.clear, .rina) {
		background: white;
	}
	.light.glass:not(.clear, .rina) img {
		opacity: 0.7;
	}
	.light.frosted img {
		filter: blur(6cqh) saturate(1.5);
	}
	.light.luca img {
		filter: blur(2.5cqh) saturate(1.4);
	}
	.light.maris img {
		filter: blur(4cqh) saturate(0.55);
	}
</style>
