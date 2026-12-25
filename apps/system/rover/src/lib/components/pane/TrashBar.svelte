<script lang="ts">
	import { t } from '@luft/i18n';
	import { Segmented } from '@luft/ui';
	import { dialogs } from '#lib/features/dialogs.svelte.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';

	interface Props {
		manager: FileManager;
	}

	let { manager }: Props = $props();

	let { items, location: shown } = $derived(manager.trash);
	let locationOptions = $derived(
		manager.trash.locations.map((location) => ({ value: location.path, label: location.name === 'Home' ? t('rover-place-home') : location.name }))
	);
</script>

<div class="trash-bar">
	{#if locationOptions.length > 1 && shown}
		<Segmented options={locationOptions} value={shown} label={t('rover-trash-location')} onchange={manager.chooseTrash} />
	{:else}
		<span>{t('rover-trash-items', { count: items.length })}</span>
	{/if}
	<div class="flex gap-2">
		<button class="button" type="button" disabled={manager.selection.size === 0} onclick={() => manager.actions.restoreTrash([...manager.selection])}>
			{t('rover-trash-restore')}
		</button>
		<button class="button danger" type="button" onclick={() => dialogs.emptyTrash(shown)}>{t('rover-empty-trash')}</button>
	</div>
</div>

<style>
	.trash-bar {
		display: flex;
		min-height: 48px;
		flex: none;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 4px 20px 6px;
		color: var(--text-muted);
		font-size: 13px;
	}
</style>
