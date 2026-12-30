<script lang="ts">
	import { t } from '@luft/i18n';
	import { BUILT_IN_ELEMENTS, completeArrangement, DEFAULT_ARRANGEMENT, mainEdge, parseArrangement, presetIn, storeArrangement, type StoredArrangement } from '@luft/taskbar';
	import Image from '@luft/symbols/icons/image';
	import Layers from '@luft/symbols/icons/layers';
	import LayoutGrid from '@luft/symbols/icons/layout-grid';
	import Lock from '@luft/symbols/icons/lock';
	import Monitor from '@luft/symbols/icons/monitor';
	import MousePointer2 from '@luft/symbols/icons/mouse-pointer-2';
	import Palette from '@luft/symbols/icons/palette';
	import PanelBottom from '@luft/symbols/icons/panel-bottom';
	import Type from '@luft/symbols/icons/type';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import { hiddenByPolicy } from '#lib/panels/registry.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import ExtensionRows from '../../extensions/ExtensionRows.svelte';
	import Preview from '../lock/Preview.svelte';
	import { useBars } from '../taskbar/bars.svelte';
	import { PRESETS, SHAPES } from '../../../../../../adler/taskbar/options';
	import { GLASS_SCHEMA, glassLabels, type Glass } from '../glass/glass';

	let { onopen }: { onopen: (section: string) => void } = $props();
	const wallpaper = currentWallpaper();
	const desktop = useSettings<{ 'color-scheme': string }>('org.gnome.desktop.interface', ['color-scheme']);
	const prefs = useSettings<{ 'taskbar-arrangement': StoredArrangement; 'dark-schedule': string }>(KESTREL_SCHEMA, ['taskbar-arrangement', 'dark-schedule']);
	const bars = useBars();
	const glass = useSettings<Glass>(GLASS_SCHEMA, ['material']);
	const shown = (section: string) => !hiddenByPolicy('appearance/' + section);
	let dark = $derived(desktop.values['color-scheme'] === 'prefer-dark');
	let automatic = $derived((prefs.values['dark-schedule'] ?? 'off') !== 'off');
	let arrangement = $derived(completeArrangement(parseArrangement(prefs.values['taskbar-arrangement'] ?? storeArrangement(DEFAULT_ARRANGEMENT)), BUILT_IN_ELEMENTS));
	let preset = $derived(presetIn(arrangement, bars.values));
	let taskbar = $derived(
		preset ? PRESETS.find(({ value }) => value === preset)! : SHAPES.find(({ value }) => value === bars.values[mainEdge(arrangement)].shape)!
	);
</script>

<div class="flex flex-col gap-2">
	<div class="pictures">
		{#if shown('wallpaper')}
			<button type="button" onclick={() => onopen('wallpaper')}>
				<span class="picture">
					{#if wallpaper.url}<img src={wallpaper.url} alt="" />{/if}
				</span>
				<span class="caption"><Image size={17} />{t('settings-page-wallpaper')}</span>
			</button>
		{/if}
		{#if shown('lock')}
			<button type="button" onclick={() => onopen('lock')}>
				<span class="picture"><Preview /></span>
				<span class="caption"><Lock size={17} />{t('settings-page-lock')}</span>
			</button>
		{/if}
	</div>

	<div class="looks">
		{#if shown('colors')}
			<button type="button" onclick={() => onopen('colors')}>
				<span class="samples" aria-hidden="true">
					{#each ['var(--accent)', '#e0a458', '#42a57d', '#3696d8', '#ad5cc8', '#de628d'] as color}
						<span style:background={color}></span>
					{/each}
				</span>
				<span class="caption"><Palette size={17} />{t('settings-page-colors')}
					<span class="ml-auto text-[13px] font-normal text-[var(--text-muted)]">{t(automatic ? 'settings-appearance-style-auto' : dark ? 'settings-appearance-style-dark' : 'settings-appearance-style-light')}</span>
				</span>
			</button>
		{/if}
		{#if shown('themes')}
			<button type="button" onclick={() => onopen('themes')}>
				<span class="themes" aria-hidden="true">
					{#if wallpaper.url}<img src={wallpaper.url} alt="" />{/if}
					<span class="light"></span><span class="dark"></span>
				</span>
				<span class="caption"><Layers size={17} />{t('settings-page-themes')}</span>
			</button>
		{/if}
	</div>
</div>

<NavGrid>
	{#if shown('taskbar')}
		<NavTile title={t('settings-page-taskbar')} icon={PanelBottom} tint="look" value={t(taskbar.label)} onclick={() => onopen('taskbar')} />
	{/if}
	<NavTile title={t('settings-appearance-glass')} icon={Layers} tint="look" value={t(glassLabels[glass.values.material ?? 'luca'])} onclick={() => onopen('glass')} />
	<NavTile title={t('settings-appearance-desktop')} icon={Monitor} tint="look" onclick={() => onopen('desktop')} />
	<NavTile title={t('settings-appearance-icons')} icon={LayoutGrid} tint="look" onclick={() => onopen('icons')} />
	<NavTile title={t('settings-page-cursors')} icon={MousePointer2} tint="look" onclick={() => onopen('cursor')} />
	<NavTile title={t('settings-appearance-text')} icon={Type} tint="look" onclick={() => onopen('text')} />
</NavGrid>
<ExtensionRows page="appearance" />

<style>
	.pictures, .looks {
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	button {
		display: flex;
		min-width: 0;
		flex-direction: column;
		overflow: hidden;
		border-radius: 18px;
		background: var(--card);
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}
	button:only-child { grid-column: 1 / -1; }
	button:hover { background: var(--card-hover); }
	.picture {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		overflow: hidden;
	}
	.picture img { width: 100%; height: 100%; object-fit: cover; }
	.caption {
		display: flex;
		align-items: center;
		gap: 10px;
		height: 44px;
		padding: 0 16px;
		width: 100%;
		font-size: 14px;
		font-weight: 500;
	}
	.samples, .themes {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 62px;
		padding-top: 12px;
		width: 100%;
	}
	.samples span {
		width: min(14%, 38px);
		aspect-ratio: 1;
		margin-inline: -2px;
		border-radius: 50%;
	}
	.themes > * {
		width: 27%;
		height: 42px;
		margin-inline: -6%;
		object-fit: cover;
		border-radius: 8px;
		box-shadow: 0 2px 6px #0003;
	}
	.light { background: #eceae5; }
	.dark { background: #353330; }
</style>
