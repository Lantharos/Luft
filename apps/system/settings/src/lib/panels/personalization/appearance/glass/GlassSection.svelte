<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Segmented, Slider, Switch } from '@luft/ui';
	import { percent } from '#lib/format.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { currentWallpaper } from '../../wallpaper/current.svelte';
	import { GLASS_SCHEMA, type Glass, type GlassKind, type GlassStyle } from './glass.js';
	import GlassPreview from './GlassPreview.svelte';

	const glass = useSettings<Glass>(GLASS_SCHEMA, ['taskbar', 'surfaces', 'windows', 'widgets', 'see-through', 'blurs', 'wallpaper-on-power-saver', 'rina-frost']);
	const wallpaper = currentWallpaper();

	let styles = $derived<{ value: GlassStyle; label: string }[]>([
		{ value: 'luca', label: t('settings-appearance-glass-luca') },
		{ value: 'maris', label: t('settings-appearance-glass-maris') },
		{ value: 'niko', label: t('settings-appearance-glass-niko') },
		{ value: 'rina', label: t('settings-appearance-glass-rina') }
	]);
	let kinds = $derived<{ key: GlassKind; title: string }[]>([
		{ key: 'taskbar', title: t('settings-appearance-glass-taskbar') },
		{ key: 'surfaces', title: t('settings-appearance-glass-surfaces') },
		{ key: 'windows', title: t('settings-appearance-glass-windows') },
		{ key: 'widgets', title: t('settings-appearance-glass-widgets') }
	]);
	let rina = $derived((['taskbar', 'surfaces', 'windows', 'widgets', 'see-through'] as const).some((kind) => glass.values[kind] === 'rina'));
	let frost = $derived(glass.values['rina-frost'] ?? 0);
</script>

<Section>
	{#each kinds as kind (kind.key)}
		<Row title={kind.title}>
			<Segmented label={kind.title} options={styles} value={glass.values[kind.key] ?? 'luca'} onchange={(style) => glass.set(kind.key, style)}>
				{#snippet item(option)}
					<span class="flex items-center gap-2 pe-1 text-[13px] font-medium">
						<GlassPreview style={option.value} wallpaper={wallpaper.url} />
						{option.label}
					</span>
				{/snippet}
			</Segmented>
		</Row>
	{/each}
	{#if rina}
		<Row title={t('settings-appearance-glass-frost')}>
			<span class="w-11 text-right tabular-nums">{percent(frost)}</span>
			{#snippet below()}
				<Slider label={t('settings-appearance-glass-frost')} min={0} max={1} value={frost} format={percent} onchange={(next) => glass.set('rina-frost', next)} />
			{/snippet}
		</Row>
	{/if}
</Section>

<Section>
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

