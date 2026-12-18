<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Slider, Switch } from '@luft/ui';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { percent } from '#lib/format.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import { GLASS_SCHEMA, glassLabels, type Glass, type GlassStyle } from './glass.js';
	import GlassPreview from './GlassPreview.svelte';

	const glass = useSettings<Glass>(GLASS_SCHEMA, ['material', 'blurs', 'wallpaper-on-power-saver', 'rina-frost']);
	const wallpaper = currentWallpaper();

	let styles = $derived<{ value: GlassStyle; label: string }[]>([
		{ value: 'luca', label: t(glassLabels.luca) },
		{ value: 'maris', label: t(glassLabels.maris) },
		{ value: 'rina', label: t(glassLabels.rina) }
	]);
	let frost = $derived(glass.values['rina-frost'] ?? 0);
</script>

<OptionTiles large title={t('settings-appearance-glass-material')} options={styles} value={glass.values.material ?? 'luca'} onchange={(material) => glass.set('material', material)}>
	{#snippet visual(option)}
		<GlassPreview style={option.value} wallpaper={wallpaper.url} {frost} />
	{/snippet}
</OptionTiles>

<Section>
	{#if glass.values.material === 'rina'}
		<Row title={t('settings-appearance-glass-frost')}>
			<span class="w-11 text-right tabular-nums">{percent(frost)}</span>
			{#snippet below()}
				<Slider label={t('settings-appearance-glass-frost')} min={0} max={1} value={frost} format={percent} onchange={(next) => glass.set('rina-frost', next)} />
			{/snippet}
		</Row>
	{/if}
	<Row title={t('settings-appearance-glass-blurs')}>
		<Switch
			label={t('settings-appearance-glass-blurs')}
			checked={(glass.values.blurs ?? 'wallpaper') === 'wallpaper'}
			onchange={(on) => glass.set('blurs', on ? 'wallpaper' : 'everything')} />
	</Row>
	<Row title={t('settings-appearance-glass-power-saver')}>
		<Switch
			label={t('settings-appearance-glass-power-saver')}
			checked={glass.values['wallpaper-on-power-saver'] ?? true}
			onchange={(on) => glass.set('wallpaper-on-power-saver', on)} />
	</Row>
</Section>
