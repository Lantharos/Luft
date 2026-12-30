<script lang="ts">
	import { t } from '@luft/i18n';
	import Columns from '@luft/symbols/icons/columns-3';
	import Keyboard from '@luft/symbols/icons/keyboard';
	import LayoutGrid from '@luft/symbols/icons/layout-grid';
	import MousePointer from '@luft/symbols/icons/mouse-pointer-2';
	import { Row, Section, Segmented, Select } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import ControlTile from '#lib/components/cards/ControlTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import SeeThroughSection from './SeeThroughSection.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import { GAPS, LAYOUTS, MODES, NEW_WINDOWS, TILING_KEYS, type TilingSettings } from '../../../../../adler/windows/options';
	import TilingPreview from './TilingPreview.svelte';

	const tiling = useSettings<TilingSettings>(KESTREL_SCHEMA, TILING_KEYS);
	const board = useSettings<{ board: boolean }>(KESTREL_SCHEMA, ['board']);
	const desktop = useSettings<{ 'enable-hot-corners': boolean }>('org.gnome.desktop.interface', ['enable-hot-corners']);
	const wallpaper = currentWallpaper();

	let mode = $derived(tiling.values['window-tiling'] ?? 'off');
	let layout = $derived(tiling.values['tiling-layout'] ?? 'dwindle');
	let gaps = $derived(tiling.values['tiling-gaps'] ?? 'medium');
	let gap = $derived(GAPS.find((option) => option.value === gaps)!.pixels);

	function translated<T>(options: { value: T; label: string }[]) {
		return options.map((option) => ({ value: option.value, label: t(option.label) }));
	}

	let modes = $derived(translated(MODES));
	let layouts = $derived(translated(LAYOUTS));
	let gapOptions = $derived(translated(GAPS));
	let newWindows = $derived(translated(NEW_WINDOWS));
</script>

<OptionTiles title={t('settings-tiling-mode')} options={modes} value={mode} large onchange={(value) => tiling.set('window-tiling', value)}>
	{#snippet visual(option)}
		<TilingPreview wallpaper={wallpaper.url} mode={option.value} {layout} {gap} />
	{/snippet}
</OptionTiles>

{#if mode === 'tiling'}
	<div class="w-2/3">
		<OptionTiles title={t('settings-tiling-layout')} options={layouts} value={layout} large onchange={(value) => tiling.set('tiling-layout', value)}>
			{#snippet visual(option)}
				<TilingPreview wallpaper={wallpaper.url} mode="tiling" layout={option.value} {gap} />
			{/snippet}
		</OptionTiles>
	</div>
{/if}

<Dash>
	{#if mode !== 'off'}
		<ControlTile title={t('settings-tiling-gaps')} icon={Columns}>
			<Segmented label={t('settings-tiling-gaps')} options={gapOptions} value={gaps} onchange={(value) => tiling.set('tiling-gaps', value)} />
		</ControlTile>
		<Card title={t('settings-tiling-shortcuts')} icon={Keyboard} onclick={() => app.open('input/shortcuts')}></Card>
	{/if}
	<ToggleTile
		title={t('settings-board')}
		description={t('settings-board-description')}
		icon={LayoutGrid}
		span={6}
		checked={board.values.board ?? true}
		onchange={(on) => board.set('board', on)}
	/>
	<ToggleTile
		title={t('settings-hot-corners')}
		description={t('settings-hot-corners-description')}
		icon={MousePointer}
		span={6}
		checked={desktop.values['enable-hot-corners'] ?? true}
		onchange={(on) => desktop.set('enable-hot-corners', on)}
	/>
</Dash>

<MoreButton title={t('settings-windows-more')}>
	{#if mode !== 'off'}
		<Section>
			<Row title={t('settings-tiling-new-windows')}>
				<Select
					label={t('settings-tiling-new-windows')}
					options={newWindows}
					value={tiling.values['tiling-new-windows'] ?? 'beside-focused'}
					onchange={(value) => tiling.set('tiling-new-windows', value)}
				/>
			</Row>
		</Section>
	{/if}
	<SeeThroughSection />
</MoreButton>
