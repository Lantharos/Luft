<script lang="ts">
	import { onDestroy } from 'svelte';
	import { t } from '@luft/i18n';
	import { events } from '#lib/bindings.js';
	import { ColumnsData } from '#lib/file-manager/view/columns.svelte.js';
	import { entryContext } from '#lib/file-manager/view/entry-props.js';
	import FolderColumn from './FolderColumn.svelte';

	const { manager } = entryContext();
	const data = new ColumnsData(manager);
	let strip = $state<HTMLDivElement>();

	$effect(() => void data.follow(data.columns));

	$effect(() => data.keep(manager.currentPath, manager.entries));

	$effect(() => events.roverDirectory(data.receive));

	onDestroy(() => void manager.watchBeside([]));

	$effect(() => {
		if (data.columns.length > 0) strip?.scrollTo({ left: strip.scrollWidth, behavior: 'smooth' });
	});
</script>

<div bind:this={strip} class="columns-strip" role="group" aria-label={t('rover-view-folder-columns')}>

	{#each data.columns as column (column.path)}
		<FolderColumn {column} entries={column.current ? manager.displayEntries : data.entries(column.path)} />
	{/each}
</div>

<style>
	.columns-strip {
		display: flex;
		min-height: 0;
		min-width: 0;
		flex: 1;
		overflow-x: auto;
		overflow-y: hidden;
	}
</style>
