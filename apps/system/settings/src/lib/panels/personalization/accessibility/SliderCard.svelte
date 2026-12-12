<script lang="ts">
	import { Slider } from '@luft/ui';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';

	interface Props {
		title: string;
		value: number;
		min: number;
		max: number;
		step: number;
		span?: number;
		format: (value: number) => string;
		onchange: (value: number) => void;
	}

	let { title, value, min, max, step, span = 3, format, onchange }: Props = $props();
</script>

<Card {title} {span}>
	<BigValue value={format(value)} size="medium" />
	<Slider label={title} {min} {max} {step} {value} {format} {onchange} />
</Card>
