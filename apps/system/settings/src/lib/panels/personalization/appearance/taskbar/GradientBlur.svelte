<script lang="ts">
	import type { Edge } from '@luft/ui/taskbar';

	let { edge, radius = 14 }: { edge: Edge; radius?: number } = $props();
</script>

<span style:mask-image={`linear-gradient(to ${edge}, transparent, rgb(0 0 0 / 80%))`} style:backdrop-filter={`blur(${radius}px)`}></span>

<style>
	span {
		position: absolute;
		z-index: -1;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
	}
</style>
