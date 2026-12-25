<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, memoryBytes } from '@luft/ui';
	import Cpu from '@luft/symbols/icons/cpu';
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import MemoryStick from '@luft/symbols/icons/memory-stick';
	import type { Machine } from '#lib/bindings.js';
	import { gigabytes } from '#lib/format.js';
	import { showsLive } from '#lib/screen/live.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import Password from './Password.svelte';

	interface Props {
		machine: Machine;
	}

	let { machine }: Props = $props();

	let memory = $derived.by(() => {
		if (machine.usage) return memoryBytes(machine.usage.memory);
		const limit = machine.limits.memory;
		if (limit.kind === 'capped') return t('terrarium-up-to', { amount: gigabytes(limit.mb) });
		if (limit.kind === 'reserved') return t('terrarium-reserved', { amount: gigabytes(limit.mb) });
		return null;
	});

	let processors = $derived.by(() => {
		if (machine.usage) return t('terrarium-processor-use', { percent: Math.round((machine.usage.processors / machines.host.processors) * 100) });
		if (machine.limits.processors !== null) return t('terrarium-up-to-processors', { count: machine.limits.processors });
		return null;
	});
</script>

<ul class="facts">
	{#if processors}<li><Cpu size={15} />{processors}</li>{/if}
	{#if memory}<li><MemoryStick size={15} />{memory}</li>{/if}
	<li><HardDrive size={15} />{t('terrarium-disk', { used: bytes(machine.disk.used), size: bytes(machine.disk.size) })}</li>
	{#if machine.account && showsLive(machine.state)}<li><Password account={machine.account} /></li>{/if}
</ul>

<style>
	.facts {
		display: flex;
		gap: 18px;
		color: var(--text-muted);
		font-size: 13px;
	}

	.facts li {
		display: flex;
		align-items: center;
		gap: 7px;
		white-space: nowrap;
	}
</style>
