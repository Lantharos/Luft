<script lang="ts">
	import type { Edge } from '@luft/ui/taskbar';
	import { fadeToward } from './paint';

	let { edge, depth, dark }: { edge: Edge; depth: number; dark: boolean } = $props();
</script>

<span class={edge} style:--depth="{depth}px" style:background={fadeToward(edge, dark)}></span>

<style>
	span {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.top {
		bottom: auto;
		height: var(--depth);
	}

	.bottom {
		top: auto;
		height: var(--depth);
	}

	.left {
		right: auto;
		width: var(--depth);
	}

	.right {
		left: auto;
		width: var(--depth);
	}
</style>
