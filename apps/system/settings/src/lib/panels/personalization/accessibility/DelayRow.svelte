<script lang="ts">
	import { Row, Slider } from '@luft/ui';
	import { seconds as format } from './duration';

	interface Props {
		title: string;
		seconds: number;
		min: number;
		max: number;
		onchange: (seconds: number) => void;
	}

	let { title, seconds, min, max, onchange }: Props = $props();
</script>

<Row {title}>
	<span class="w-12 text-right tabular-nums">{format(seconds)}</span>
	{#snippet below()}
		<Slider label={title} {min} {max} step={0.1} value={seconds} {format} {onchange} />
	{/snippet}
</Row>
