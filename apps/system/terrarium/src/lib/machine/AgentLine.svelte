<script lang="ts">
	import { t } from '@luft/i18n';
	import { Spinner } from '@luft/ui';
	import Hand from '@luft/symbols/icons/hand';
	import { commands, type Machine } from '#lib/bindings.js';
	import { machines } from '#lib/state/machines.svelte.js';

	interface Props {
		machine: Machine;
		agent: string;
	}

	let { machine, agent }: Props = $props();

	let taking = $state(false);

	async function takeOver() {
		taking = true;
		await machines.run(() => commands.takeOver({ id: machine.id }));
		taking = false;
	}
</script>

<div class="agent">
	<span class={['pulse', { idle: !machine.activity }]}></span>
	<span class="font-medium">{agent}</span>
	{#if machine.activity}
		<code class="activity" data-selectable>{machine.activity}</code>
	{/if}
	<button type="button" class="button primary ml-auto" disabled={taking} onclick={takeOver}>
		{#if taking}<Spinner size={16} />{:else}<Hand size={16} />{/if}
		{t('terrarium-take-over')}
	</button>
</div>

<style>
	.agent {
		display: flex;
		flex: none;
		align-items: center;
		gap: 10px;
		border-radius: 16px;
		padding: 10px 12px 10px 16px;
		background: var(--surface);
	}

	.pulse {
		height: 8px;
		width: 8px;
		flex: none;
		border-radius: var(--radius-pill);
		background: #a6c9a8;
		box-shadow: 0 0 0 4px color-mix(in oklab, #a6c9a8 22%, transparent);
	}

	.pulse.idle {
		background: var(--text-muted);
		box-shadow: none;
	}

	.activity {
		min-width: 0;
		overflow: hidden;
		color: var(--text-muted);
		font-family: var(--font-mono);
		font-size: 12.5px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
