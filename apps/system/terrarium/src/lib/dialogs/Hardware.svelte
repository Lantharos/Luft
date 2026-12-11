<script lang="ts">
	import { t } from '@luft/i18n';
	import { Slider, Switch } from '@luft/ui';
	import { gigabytes } from '#lib/format.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import SettingRow from './SettingRow.svelte';

	interface Props {
		memoryMb: number;
		cpus: number;
		fresh: boolean;
	}

	let { memoryMb = $bindable(), cpus = $bindable(), fresh = $bindable() }: Props = $props();

	const GIB = 1024;
	const LEAST_MEMORY = 2 * GIB;

	let most = $derived(Math.max(LEAST_MEMORY, Math.floor(machines.host.memoryMb / GIB) * GIB));
</script>

<SettingRow label={t('terrarium-memory')}>
	<div class="slider">
		<Slider label={t('terrarium-memory')} value={Math.min(memoryMb, most)} min={LEAST_MEMORY} max={most} step={GIB} format={gigabytes} onchange={(value) => (memoryMb = value)} oninput={(value) => (memoryMb = value)} />
		<output>{gigabytes(memoryMb)}</output>
	</div>
</SettingRow>
<SettingRow label={t('terrarium-processors')}>
	<div class="slider">
		<Slider label={t('terrarium-processors')} value={Math.min(cpus, machines.host.cpus)} min={1} max={machines.host.cpus} step={1} format={String} onchange={(value) => (cpus = value)} oninput={(value) => (cpus = value)} />
		<output>{cpus}</output>
	</div>
</SettingRow>
<SettingRow label={t('terrarium-fresh')}>
	<Switch label={t('terrarium-fresh')} checked={fresh} onchange={(checked) => (fresh = checked)} />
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
		width: 52px;
		text-align: right;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}
</style>
