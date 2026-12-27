<script lang="ts">
	import type { Box, Shape } from '@luft/ui/taskbar';

	interface Props {
		box: Box;
		shape: Shape;
		style: string;
		selected: boolean;
		onpress: (event: PointerEvent, box: Box) => void;
	}

	let { box, shape, style, selected, onpress }: Props = $props();
</script>

<div
	role="presentation"
	class={['band', { floating: shape === 'floating', selected }]}
	{style}
	style:left="{box.x}px"
	style:top="{box.y}px"
	style:width="{box.width}px"
	style:height="{box.height}px"
	onpointerdown={(event) => onpress(event, box)}
></div>

<style>
	.band {
		position: absolute;
		isolation: isolate;
		background: var(--surface);
		backdrop-filter: var(--backdrop);
		cursor: grab;
		pointer-events: auto;
		transition:
			left var(--spring-snappy-duration) var(--spring-snappy),
			top var(--spring-snappy-duration) var(--spring-snappy),
			width var(--spring-snappy-duration) var(--spring-snappy),
			height var(--spring-snappy-duration) var(--spring-snappy),
			border-radius var(--spring-snappy-duration) var(--spring-snappy);
	}

	.floating {
		border-radius: var(--radius);
	}

	.selected::after {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 2px white;
		content: '';
	}
</style>
