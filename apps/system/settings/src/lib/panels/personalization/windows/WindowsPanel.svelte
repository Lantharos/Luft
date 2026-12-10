<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Segmented, Select, Switch } from '@luft/ui';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import SeeThroughSection from './SeeThroughSection.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import { GAPS, LAYOUTS, MODES, NEW_WINDOWS, TILING_KEYS, type TilingSettings } from './options';
	import TilingPreview from './TilingPreview.svelte';

	const tiling = useSettings<TilingSettings>(KESTREL_SCHEMA, TILING_KEYS);
	const board = useSettings<{ board: boolean }>(KESTREL_SCHEMA, ['board']);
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

<Section>
	{#if mode !== 'off'}
		<Row title={t('settings-tiling-gaps')}>
			<Segmented label={t('settings-tiling-gaps')} options={gapOptions} value={gaps} onchange={(value) => tiling.set('tiling-gaps', value)} />
		</Row>
		<Row title={t('settings-tiling-shortcuts')} onclick={() => app.open('input/shortcuts')} />
	{/if}
	<Row title={t('settings-board')} description={t('settings-board-description')}>
		<Switch label={t('settings-board')} checked={board.values.board ?? true} onchange={(on) => board.set('board', on)} />
	</Row>
</Section>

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
