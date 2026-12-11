<script lang="ts">
	import { TitleBar } from '@luft/ui';
	import type { Machine } from '#lib/bindings.js';
	import Stage from '#lib/screen/Stage.svelte';
	import { popouts } from '#lib/state/popouts.svelte.js';
	import AgentLine from './AgentLine.svelte';
	import Facts from './Facts.svelte';
	import MachineActions from './MachineActions.svelte';
	import Snapshots from './Snapshots.svelte';

	interface Props {
		machine: Machine;
	}

	let { machine }: Props = $props();

	const BELOW = 90;
</script>

<TitleBar title={machine.name}>
	{#snippet actions()}
		<MachineActions {machine} />
	{/snippet}
</TitleBar>
<div class="flex min-h-0 flex-1 flex-col px-7 pt-1 pb-6">
	<Stage {machine} reserve={BELOW} away={popouts.open.has(machine.id)}>
		{#snippet below()}
			{#if machine.origin.kind === 'agent'}
				<AgentLine {machine} agent={machine.origin.name} />
			{:else}
				<div class="flex items-start gap-6">
					<Facts {machine} />
					<Snapshots {machine} />
				</div>
			{/if}
		{/snippet}
	</Stage>
</div>
