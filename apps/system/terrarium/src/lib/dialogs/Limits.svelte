<script lang="ts">
	import { t } from '@luft/i18n';
	import { Slider, Switch } from '@luft/ui';
	import type { Limits } from '#lib/bindings.js';
	import { gigabytes } from '#lib/format.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import SettingRow from './SettingRow.svelte';

	interface Props {
		limits: Limits;
		/** Whether the machine has to be off before its memory can change. */
		memoryFixed?: boolean;
	}

	let { limits = $bindable(), memoryFixed = false }: Props = $props();

	const GIB = 1024;

	let most = $derived(machines.host.memoryMb);
	let processors = $derived(machines.host.processors);
	let memoryMb = $derived(limits.memory.kind === 'shared' ? most : Math.min(limits.memory.mb, most));
	let reserved = $derived(limits.memory.kind === 'reserved');

	function setMemory(mb: number, reserve: boolean) {
		const memory = mb >= most ? { kind: 'shared' as const } : { kind: reserve ? ('reserved' as const) : ('capped' as const), mb };
		limits = { ...limits, memory };
	}

	const memoryLabel = (mb: number) => (mb >= most ? t('terrarium-no-limit') : gigabytes(mb));
	const processorsLabel = (count: number) => (count >= processors ? t('terrarium-all-processors') : String(count));
</script>

<SettingRow label={t('terrarium-memory')}>
	<div class="slider">
		<Slider label={t('terrarium-memory')} value={memoryMb} disabled={memoryFixed} min={GIB} max={most} step={GIB} format={memoryLabel} onchange={(mb) => setMemory(mb, reserved)} oninput={(mb) => setMemory(mb, reserved)} />
		<output>{memoryLabel(memoryMb)}</output>
	</div>
</SettingRow>
<SettingRow label={t('terrarium-reserve')}>
	<Switch label={t('terrarium-reserve')} checked={reserved} disabled={memoryFixed || limits.memory.kind === 'shared'} onchange={(reserve) => setMemory(memoryMb, reserve)} />
</SettingRow>
<SettingRow label={t('terrarium-processors')}>
	<div class="slider">
		<Slider
			label={t('terrarium-processors')}
			value={limits.processors ?? processors}
			min={1}
			max={processors}
			step={1}
			format={processorsLabel}
			onchange={(count) => (limits = { ...limits, processors: count >= processors ? null : count })}
			oninput={(count) => (limits = { ...limits, processors: count >= processors ? null : count })}
		/>
		<output>{processorsLabel(limits.processors ?? processors)}</output>
	</div>
</SettingRow>

<style>
	.slider {
		display: flex;
		width: 240px;
		align-items: center;
		gap: 12px;
	}

	.slider :global(> :first-child) {
		flex: 1;
	}

	output {
		width: 64px;
		text-align: right;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
</style>
