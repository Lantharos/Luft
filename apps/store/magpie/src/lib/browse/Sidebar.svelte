<script lang="ts">
	import { t } from '@luft/i18n';
	import { SpringValue } from '@luft/ui';
	import { chrome } from '#lib/app/chrome.svelte.js';
	import PageThumbnails from '#lib/document/PageThumbnails.svelte';
	import { documentState } from '#lib/document/state.svelte.js';
	import { library } from '#lib/library/library.svelte.js';
	import { folderTitle } from '#lib/library/places.js';
	import { player } from '#lib/music/player.svelte.js';
	import QueueList from '#lib/music/QueueList.svelte';
	import FolderGrid from './FolderGrid.svelte';
	import Places from './Places.svelte';

	let open = $derived(chrome.sidebar && !chrome.fullscreen);
	let aside = $state<HTMLElement>();
	let content: SpringValue | null = null;
	let wasOpen: boolean | null = null;

	$effect(() => {
		const opening = open;
		const neighbour = aside?.nextElementSibling;
		if (wasOpen !== null && wasOpen !== opening && neighbour instanceof HTMLElement) {
			content ??= new SpringValue(neighbour, (x) => ({ translate: `${x}px 0` }));
			const width = aside!.offsetWidth;
			content.set(content.value + (opening ? -width : width));
			void content.to(0);
		}
		wasOpen = opening;
	});
	let title = $derived(library.group === 'audio' ? t('magpie-panel-queue') : library.group === 'document' ? t('magpie-panel-pages') : library.folder ? folderTitle(library.folder, library.places) : '');
	let summary = $derived.by(() => {
		if (library.group === 'audio') return t('magpie-sidebar-songs', { count: player.queue.length });
		if (library.group === 'document') return documentState.pages ? t('magpie-sidebar-pages', { count: documentState.pages }) : '';
		if (library.group === 'font') return t('magpie-sidebar-fonts', { count: library.siblings.length });
		const photos = library.siblings.filter((item) => item.kind === 'image').length;
		const videos = library.siblings.length - photos;
		if (!videos) return t('magpie-sidebar-photos', { count: photos });
		if (!photos) return t('magpie-sidebar-videos', { count: videos });
		return t('magpie-sidebar-photos-videos', { photos, videos });
	});
</script>

<aside bind:this={aside} class={['glass-sidebar sidebar', { collapsed: !open }]} aria-hidden={!open} inert={!open}>
	<div class="inner drag-region">
		<div class="flex-none p-3">
			<Places />
		</div>
		{#if library.current}
			<header class="flex-none px-5 pt-2 pb-2">
				<p class="truncate text-[13px] font-semibold text-[var(--text)]">{title}</p>
				<p class="truncate text-[12px] text-[var(--sidebar-text-muted)]">{summary}</p>
			</header>
			{#if library.group === 'visual' || library.group === 'font'}
				<FolderGrid />
			{:else if library.group === 'audio'}
				<QueueList />
			{:else if library.group === 'document'}
				<PageThumbnails />
			{/if}
		{/if}
	</div>
</aside>

<style>
	.sidebar {
		overflow: hidden;
		transition: translate var(--spring-snappy-duration) var(--spring-snappy);
	}

	.sidebar.collapsed {
		position: absolute;
		inset-block: 0;
		left: 0;
		translate: -100% 0;
	}

	.inner {
		display: flex;
		height: 100%;
		width: var(--sidebar-width);
		flex-direction: column;
	}
</style>
