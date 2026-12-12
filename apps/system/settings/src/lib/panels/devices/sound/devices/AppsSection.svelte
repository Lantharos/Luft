<script lang="ts">
	import type { AppView, DeviceView } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import AppCard from './AppCard.svelte';

	interface Props {
		apps: AppView[];
		outputs: DeviceView[];
		max: number;
	}

	let { apps, outputs, max }: Props = $props();

	let choices = $derived(outputs.map((device) => ({ value: device.index, label: device.description })));
</script>

<Dash>
	{#each apps as app (app.index)}
		<AppCard {app} {choices} {max} />
	{/each}
</Dash>
