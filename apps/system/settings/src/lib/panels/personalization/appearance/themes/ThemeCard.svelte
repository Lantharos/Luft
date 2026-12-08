<script lang="ts">
	import { fileUrl } from '@lantharos/sabine';
	import { t } from '@luft/i18n';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { MenuButton, MenuItem, MenuSeparator } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Theme } from '#lib/bindings.js';
	import DesktopScene from '../scene/DesktopScene.svelte';
	import { accentOf, sceneOf } from '../scene/scene';
	import type { ThemeAction } from './themes.svelte';

	interface Props {
		theme: Theme;
		selected: boolean;
		changed: boolean;
		shape: number;
		onapply: () => void;
		onaction: (action: ThemeAction) => void;
	}

	const ACTION_NAMES: Record<Exclude<ThemeAction, 'delete'>, string> = {
		rename: 'settings-themes-rename',
		duplicate: 'settings-themes-duplicate',
		export: 'settings-themes-export'
	};

	let { theme, selected, changed, shape, onapply, onaction }: Props = $props();

	let path = $derived(theme.wallpaper);
	let wallpaper = $state<string | null>(null);
	let scene = $derived(sceneOf((schema, key) => theme.settings[schema]?.[key], wallpaper));
	let actions = $derived<(keyof typeof ACTION_NAMES)[]>(theme.user ? ['rename', 'duplicate', 'export'] : ['duplicate', 'export']);

	$effect(() => {
		const wanted = path;
		wallpaper = null;
		if (wanted) void commands.appearanceThumbnail({ path: wanted }).then((preview) => wanted === path && (wallpaper = fileUrl(preview)));
	});
</script>

<div class="theme">
	<button type="button" class="card" class:selected class:changed aria-pressed={selected} aria-label={theme.name} onclick={onapply}>
		<DesktopScene {scene} accent={accentOf(scene, theme.wallpaperAccent)} {shape} />
	</button>
	<div class="flex items-center justify-between gap-1 pl-0.5">
		<span class="caption">{theme.name}</span>
		<MenuButton class="icon-button size-7" label={t('settings-themes-more', { name: theme.name })} align="end">
			{#snippet trigger()}<Ellipsis size={16} />{/snippet}
			{#snippet children(close)}
				{#each actions as action (action)}
					<MenuItem
						onclick={() => {
							close();
							onaction(action);
						}}>{t(ACTION_NAMES[action])}</MenuItem
					>
				{/each}
				{#if theme.user}
					<MenuSeparator />
					<MenuItem
						danger
						onclick={() => {
							close();
							onaction('delete');
						}}>{t('settings-themes-delete')}</MenuItem
					>
				{/if}
			{/snippet}
		</MenuButton>
	</div>
</div>

<style>
	.theme {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 6px;
	}

	.card {
		overflow: hidden;
		border-radius: 12px;
		background: var(--control);
		transition: box-shadow var(--motion-tap) var(--ease-decelerate);
	}

	.card:hover {
		box-shadow: 0 0 0 2px var(--content), 0 0 0 4px var(--hairline);
	}

	.card:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 3px;
	}

	.card.selected {
		box-shadow: 0 0 0 2px var(--content), 0 0 0 4px var(--accent);
	}

	.card.selected.changed {
		box-shadow: 0 0 0 2px var(--content), 0 0 0 4px color-mix(in srgb, var(--accent) 45%, transparent);
	}

	.caption {
		overflow: hidden;
		font-size: 13px;
		color: var(--text-soft);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
