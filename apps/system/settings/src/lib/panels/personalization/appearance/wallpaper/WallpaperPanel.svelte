<script lang="ts">
	import { t } from '@luft/i18n';
	import FolderOpen from '@luft/symbols/icons/folder-open';
	import ImagePlus from '@luft/symbols/icons/image-plus';
	import Palette from '@luft/symbols/icons/palette';
	import { Row, Section, Select } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { policy } from '#lib/state/policy.svelte.js';
	import WallpaperTheme from '../themes/WallpaperTheme.svelte';
	import { openFolder, uriToPath } from './api';
	import type { WallpaperChoice } from './choice.svelte';
	import GroupRow from './grid/GroupRow.svelte';
	import WallpaperGrid from './grid/WallpaperGrid.svelte';
	import LiveWallpaperOnBattery from './options/LiveWallpaperOnBattery.svelte';
	import Shuffle from './options/Shuffle.svelte';
	import { wallpaperLibrary } from './library.svelte';
	import WallpaperPreview from './WallpaperPreview.svelte';

	interface Props {
		choice: WallpaperChoice;
		shape: number;
		onopen: (group: string) => void;
	}

	let { choice, shape, onopen }: Props = $props();

	let fitOptions = $derived([
		{ value: 'zoom', label: t('settings-appearance-wallpaper-fill') },
		{ value: 'scaled', label: t('settings-appearance-wallpaper-fit') },
		{ value: 'centered', label: t('settings-appearance-wallpaper-center') },
		{ value: 'stretched', label: t('settings-appearance-wallpaper-stretch') },
		{ value: 'wallpaper', label: t('settings-appearance-wallpaper-tile') },
		{ value: 'spanned', label: t('settings-appearance-wallpaper-span') }
	]);

	async function choosePicture() {
		const selection = await commands.appearanceChoosePicture({ kind: 'wallpaper' });
		if (!selection) return;
		const path = uriToPath(selection.uri);
		await choice.choose({ path, name: path, live: /\.(mp4|mkv|webm|mov)$/i.test(path) });
	}

	let theming = $state(false);

	const managed = $derived(policy.current?.appearance.wallpaper != null);

	let available = $derived(
		choice.current && wallpaperLibrary.loaded && !wallpaperLibrary.includes(choice.current) ? [choice.currentWallpaper, ...wallpaperLibrary.loose] : wallpaperLibrary.loose
	);
</script>

<Section>
	{#if choice.current}
		<div class="px-4 pt-4">
			<WallpaperPreview path={choice.current} focus={choice.focus} fill={choice.fit === 'zoom'} {shape} onchange={choice.reposition} />
		</div>
	{/if}
	{#if managed}
		<Row title={t('settings-page-wallpaper')} locked />
	{:else}
		{#if wallpaperLibrary.empty}
			<p class="empty">{t('settings-appearance-wallpaper-empty')}</p>
		{/if}
		<WallpaperGrid wallpapers={available} {choice} {shape}>
			<button type="button" class="add-tile" style:aspect-ratio={shape} onclick={() => commands.appearanceAddWallpapers()}>
				<ImagePlus size={22} />
				<span>{t('settings-appearance-wallpaper-add')}</span>
			</button>
		</WallpaperGrid>
	{/if}
</Section>

{#if wallpaperLibrary.groups.length && !managed}
	<Section>
		{#each wallpaperLibrary.groups as group (group.id)}
			<GroupRow {group} current={choice.current} {shape} onopen={() => onopen(group.id)} />
		{/each}
	</Section>
{/if}

<Section>
	{#if !managed}
		<Row title={t('settings-wallpaper-choose')} icon={ImagePlus} onclick={choosePicture} />
		<Shuffle />
	{/if}
	{#if choice.current}
		<Row title={t('settings-themes-from-wallpaper')} icon={Palette} onclick={() => (theming = true)} />
	{/if}
	<Row title={t('settings-appearance-wallpaper-folder')} description={t('settings-appearance-wallpaper-folder-description')} icon={FolderOpen} onclick={openFolder} />
	<Row title={t('settings-appearance-wallpaper-fit-title')} description={t('settings-appearance-wallpaper-fit-description')}>
		<Select label={t('settings-appearance-wallpaper-fit-title')} options={fitOptions} value={choice.fit} onchange={choice.setFit} />
	</Row>
	<LiveWallpaperOnBattery />
</Section>

{#if theming && choice.current}
	<WallpaperTheme path={choice.current} onclose={() => (theming = false)} />
{/if}

<style>
	.empty {
		padding: 16px 16px 0;
		font-size: 13px;
		line-height: 1.45;
		color: var(--text-muted);
	}

	.add-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		border-radius: 14px;
		background: var(--control);
		font-size: 13px;
		color: var(--text-soft);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.add-tile:hover {
		background: var(--control-hover);
	}
</style>
