<script lang="ts">
	import type { Edge } from '@luft/ui/taskbar';

	let { edge, radius = 14, extended = false }: { edge: Edge; radius?: number; extended?: boolean } = $props();
</script>

<span class={extended ? edge : undefined} style:mask-image={`linear-gradient(to ${edge}, transparent, rgb(0 0 0 / 80%))`} style:backdrop-filter={`blur(${radius}px)`}></span>

<style>
	span {
		position: absolute;
		z-index: -1;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
	}

	.bottom { top: -50%; }
	.top { bottom: -50%; }
	.left { right: -50%; }
	.right { left: -50%; }
</style>
