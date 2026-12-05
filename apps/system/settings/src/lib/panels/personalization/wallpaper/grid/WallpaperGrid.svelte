<script lang="ts">
	import { t } from '@luft/i18n';
	import { ContextMenu, MenuItem } from '@luft/ui';
	import type { Snippet } from 'svelte';
	import type { Wallpaper } from '#lib/bindings.js';
	import WallpaperTheme from '../../appearance/themes/WallpaperTheme.svelte';
	import type { WallpaperChoice } from '../choice.svelte';
	import WallpaperTile from './WallpaperTile.svelte';

	interface Props {
		wallpapers: Wallpaper[];
		choice: WallpaperChoice;
		shape: number;
		children?: Snippet;
	}

	let { wallpapers, choice, shape, children }: Props = $props();

	let menu = $state<{ wallpaper: Wallpaper; at: { x: number; y: number } } | null>(null);
	let theming = $state<Wallpaper | null>(null);
</script>

<div class="grid grid-cols-[repeat(auto-fill,minmax(var(--tile),1fr))] gap-3 p-4" style:--tile="{Math.round(120 * Math.sqrt(shape))}px">
	{#each wallpapers as wallpaper (wallpaper.path)}
		<WallpaperTile {wallpaper} selected={wallpaper.path === choice.current} focus={choice.focusOf(wallpaper)} {shape} onselect={() => choice.choose(wallpaper)} onmenu={(at) => (menu = { wallpaper, at })} />
	{/each}
	{@render children?.()}
</div>

{#if menu}
	{@const { wallpaper, at } = menu}
	<ContextMenu {at} onclose={() => (menu = null)}>
		<MenuItem
			onclick={() => {
				theming = wallpaper;
				menu = null;
			}}>{t('settings-themes-from-wallpaper')}</MenuItem
		>
	</ContextMenu>
{/if}

{#if theming}
	<WallpaperTheme path={theming.path} onclose={() => (theming = null)} />
{/if}
