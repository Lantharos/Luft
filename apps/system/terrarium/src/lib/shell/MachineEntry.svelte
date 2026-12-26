<script lang="ts">
	import Power from '@luft/symbols/icons/power';
	import type { Machine } from '#lib/bindings.js';
	import { stateLabel } from '#lib/format.js';
	import { isAgents, machines } from '#lib/state/machines.svelte.js';
	import { step } from './step';

	interface Props {
		machine: Machine;
	}

	let { machine }: Props = $props();

	let active = $derived(machines.selected?.id === machine.id);
	let picture = $derived(machines.pictures.get(machine.id));
	let off = $derived(machine.state === 'off' || machine.state === 'preparing' || !picture);
	let detail = $derived(isAgents(machine) && machine.origin.kind === 'agent' ? machine.origin.name : stateLabel(machine));
</script>

<button type="button" class="nav-item tall entry" data-machine={machine.id} aria-current={active ? 'page' : undefined} onclick={() => machines.select(machine.id)} onkeydown={step}>
	{#if off}
		<span class="thumb blank"><Power size={14} /></span>
	{:else}
		<img class={['thumb', { asleep: machine.state === 'asleep' }]} src={picture} alt="" draggable="false" />
	{/if}
	<span class="flex min-w-0 flex-1 flex-col gap-px">
		<span class="truncate text-[14px]">{machine.name}</span>
		<span class="nav-detail truncate">{detail}</span>
	</span>
</button>

<style>
	.entry {
		gap: 12px;
		padding-inline: 8px;
		border-radius: 14px;
	}

	.thumb {
		height: 33px;
		width: 52px;
		flex: none;
		border-radius: 6px;
		background: #000;
		object-fit: cover;
		box-shadow: 0 0 0 1px var(--screen-edge);
	}

	.thumb.blank {
		display: grid;
		place-items: center;
		background: var(--sidebar-control);
		color: var(--sidebar-text-muted);
		box-shadow: none;
	}

	.thumb.asleep {
		filter: grayscale(0.7) brightness(0.55);
	}
</style>
