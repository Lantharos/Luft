<script lang="ts">
	import { t } from '@luft/i18n';
	import { selectionPill } from '@luft/ui';
	import Plus from '@luft/symbols/icons/plus';
	import { dialogs } from '#lib/state/dialogs.svelte.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import MachineEntry from './MachineEntry.svelte';
</script>

<aside class="glass-sidebar drag-region gap-3 p-(--sheet-inset)">
	<button type="button" class="new" onclick={() => dialogs.open({ kind: 'new' })}>
		<Plus size={16} />
		<span>{t('terrarium-new')}</span>
	</button>
	<nav class="hidden-scroll scroll-fade flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto" aria-label={t('terrarium-machines')} {@attach selectionPill()}>
		{#each machines.yours as machine (machine.id)}
			<MachineEntry {machine} />
		{/each}
		{#if machines.agents.length}
			<p class="nav-heading mt-4">{t('terrarium-from-agents')}</p>
			{#each machines.agents as machine (machine.id)}
				<MachineEntry {machine} />
			{/each}
		{/if}
	</nav>
</aside>

<style>
	.new {
		display: flex;
		height: 40px;
		flex: none;
		align-items: center;
		gap: 10px;
		border-radius: var(--radius-pill);
		padding-inline: 14px;
		background: var(--sidebar-control);
		color: var(--sidebar-active-text);
		font-size: 14px;
		font-weight: 500;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.new:hover {
		background: var(--sidebar-control-hover);
	}
</style>
