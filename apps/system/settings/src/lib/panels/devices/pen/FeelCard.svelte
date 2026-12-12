<script lang="ts">
	import Card from '#lib/components/cards/Card.svelte';
	import { FEELS, feelOf } from './actions';
	import FeelSlider from './FeelSlider.svelte';

	interface Props {
		title: string;
		span: number;
		curve: number[] | undefined;
		onchange: (curve: number[]) => void;
	}

	let { title, span, curve, onchange }: Props = $props();

	let points = $derived(FEELS[feelOf(curve)]);
	let path = $derived(`M0 100 C${points[0]} ${100 - points[1]} ${points[2]} ${100 - points[3]} 100 0`);
</script>

<Card {title} {span}>
	<div class="flex items-center gap-4">
		<svg class="curve" viewBox="-4 -4 108 108" aria-hidden="true">
			<path class="frame" d="M0 0V100H100" />
			<path class="line" d={path} />
		</svg>
		<div class="min-w-0 flex-1">
			<FeelSlider label={title} {curve} {onchange} />
		</div>
	</div>
</Card>

<style>
	.curve {
		width: 44px;
		height: 44px;
		flex: none;
		overflow: visible;
	}

	path {
		fill: none;
		vector-effect: non-scaling-stroke;
	}

	.frame {
		stroke: var(--hairline);
		stroke-width: 1.5;
	}

	.line {
		stroke: var(--accent);
		stroke-width: 2.5;
		stroke-linecap: round;
		transition: d var(--motion-standard) var(--ease-decelerate);
	}
</style>
