<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, Spinner } from '@luft/ui';
	import { describe } from '#lib/features/cloud.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';

	interface Props {
		manager: FileManager;
	}

	let { manager }: Props = $props();

	let count = $derived(manager.displayEntries.length);
	let selectedSize = $derived(
		manager.selection.size === 0 ? 0 : manager.selectedEntries.reduce((total, entry) => total + (entry.isDir ? 0 : entry.size), 0)
	);
	let summary = $derived.by(() => {
		if (count === 0 && manager.loading.active) return '';
		if (manager.selection.size === 0) return t('rover-status-items', { count });
		const selected = { selected: manager.selection.size, count };
		return selectedSize > 0 ? t('rover-status-selected-size', { ...selected, size: bytes(selectedSize) }) : t('rover-status-selected', selected);
	});
	let cloudDrive = $derived(manager.view === 'home' ? manager.cloud.holding(manager.currentPath) : undefined);
	let drive = $derived(manager.view === 'home' && !cloudDrive ? manager.drives.filling(manager.currentPath) : undefined);
</script>

<footer class="status-bar">
	<span class="min-w-0 truncate">{summary}</span>
	<span class="flex min-w-0 items-center gap-3">
		{#if manager.notice}
			<span class="truncate text-[var(--danger)]" role="status">{manager.notice}</span>
		{:else}
			{#if cloudDrive?.state === 'connecting'}<Spinner size={12} />{/if}
			{#if cloudDrive}
				<span class="truncate">{describe(cloudDrive)}</span>
			{:else if drive}
				<span class="shrink-0">{t('rover-status-free', { size: bytes(drive.availableSpace) })}</span>

			{/if}
		{/if}
	</span>
</footer>

<style>
	.status-bar {
		display: flex;
		height: 30px;
		flex: none;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding-inline: 18px;
		color: var(--text-muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		box-shadow: 0 -1px 0 var(--hairline);
	}
</style>
