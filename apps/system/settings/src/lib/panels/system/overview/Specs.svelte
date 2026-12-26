<script lang="ts">
	import Cpu from '@luft/symbols/icons/cpu';
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import MemoryStick from '@luft/symbols/icons/memory-stick';
	import Microchip from '@luft/symbols/icons/microchip';
	import { t } from '@luft/i18n';
	import { bytes } from '@luft/ui';
	import type { About } from '#lib/bindings.js';
	import BigValue from '#lib/components/cards/BigValue.svelte';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Meter from '#lib/components/cards/Meter.svelte';
	import { binaryBytes } from '#lib/format.js';
	import { openDisks } from './api';
	import ProblemsCard from './problems/ProblemsCard.svelte';

	let { about }: { about: About } = $props();
</script>

<Dash>
	{#if about.processor}
		<Card title={t('settings-about-processor')} icon={Cpu} span={3}>
			<BigValue value={about.processor} size="medium" />
		</Card>
	{/if}
	{#if about.memory}
		<Card title={t('settings-about-memory')} icon={MemoryStick} span={1}>
			<BigValue value={binaryBytes(about.memory)} />
		</Card>
	{/if}
	{#if about.graphics.length}
		<Card title={t('settings-about-graphics')} icon={Microchip} span={2}>
			{#each about.graphics as adapter (adapter)}
				<BigValue value={adapter} size="medium" />
			{/each}
		</Card>
	{/if}
	{#if about.storage}
		{const storage = $derived(about.storage)}
		<Card title={t('settings-about-storage')} icon={HardDrive} span={4}>
			{#snippet action()}
				{#if storage.manageable}
					<button type="button" class="button -my-2 -mr-2 min-h-8! px-3! text-[13px]!" onclick={openDisks}>{t('settings-about-manage-drives')}</button>
				{/if}
			{/snippet}
			<BigValue value={bytes(storage.free)} unit={t('settings-system-storage-of', { total: bytes(storage.total) })} />
			<Meter level={1 - storage.free / storage.total} />
		</Card>
	{/if}
	<ProblemsCard />
</Dash>
