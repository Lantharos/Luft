<script lang="ts">
	import { t } from '@luft/i18n';
	import { AppIcon, appearance, Row, Section, type AppIconStyle } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { App } from '#lib/bindings.js';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import Swatches from '#lib/components/pickers/Swatches.svelte';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';

	type Kestrel = {
		'app-icon-style': AppIconStyle;
		'app-icon-tint': string;
		'favorite-apps': string[];
	};

	const PREVIEW_COUNT = 4;
	const STYLES: { value: AppIconStyle; label: string }[] = [
		{ value: 'default', label: 'settings-appearance-icons-original' },
		{ value: 'tinted', label: 'settings-appearance-icons-tinted' },
		{ value: 'clear', label: 'settings-appearance-icons-clear' },
		{ value: 'monochrome', label: 'settings-appearance-icons-monochrome' }
	];
	const TINTS = [
		{ value: '#3584e4', label: 'settings-appearance-tint-blue' },
		{ value: '#2190a4', label: 'settings-appearance-tint-teal' },
		{ value: '#3a944a', label: 'settings-appearance-tint-green' },
		{ value: '#c88800', label: 'settings-appearance-tint-yellow' },
		{ value: '#ed5b00', label: 'settings-appearance-tint-orange' },
		{ value: '#e62d42', label: 'settings-appearance-tint-red' },
		{ value: '#d56199', label: 'settings-appearance-tint-pink' },
		{ value: '#9141ac', label: 'settings-appearance-tint-purple' },
		{ value: '#6f8396', label: 'settings-appearance-tint-slate' }
	];

	const kestrel = useSettings<Kestrel>(KESTREL_SCHEMA, ['app-icon-style', 'app-icon-tint', 'favorite-apps']);

	const wallpaper = currentWallpaper();
	let styles = $derived(STYLES.map(({ value, label }) => ({ value, label: t(label) })));

	let installed = $state<App[]>([]);
	let style = $derived(kestrel.values['app-icon-style'] ?? 'default');
	let tint = $derived(kestrel.values['app-icon-tint'] ?? '');
	let tints = $derived([
		{ value: '', label: t('settings-appearance-accent'), color: appearance.accent ?? 'var(--accent)' },
		...TINTS.map((tint) => ({ value: tint.value, label: t(tint.label), color: tint.value }))
	]);
	let preview = $derived.by(() => {
		const byId = new Map(installed.map((app) => [app.id, app]));
		const favorites = (kestrel.values['favorite-apps'] ?? []).map((id) => byId.get(id)).filter((app) => app !== undefined);
		return [...new Set([...favorites, ...installed])].slice(0, PREVIEW_COUNT);
	});

	$effect(() => {
		commands.appsInstalled().then((apps) => (installed = apps));
	});
</script>

<OptionTiles title={t('settings-appearance-style')} options={styles} value={style} large onchange={(value) => kestrel.set('app-icon-style', value)}>
	{#snippet visual(option)}
		<span class="icons" aria-hidden="true">
			{#if wallpaper.url}
				<img src={wallpaper.url} alt="" decoding="async" class="absolute inset-0 size-full object-cover" />
			{/if}
			<span class="relative grid grid-cols-2 gap-2">
				{#each preview as app (app.id)}
					<AppIcon icon={app.icon} id={app.id} size={32} style={option.value} />
				{/each}
			</span>
		</span>
	{/snippet}
</OptionTiles>

{#if style === 'tinted'}
	<Section>
		<Row title={t('settings-appearance-tint')} description={t('settings-appearance-tint-description')}>
			<Swatches label={t('settings-appearance-tint')} options={tints} value={tint} onchange={(value) => kestrel.set('app-icon-tint', value)} />
		</Row>
	</Section>
{/if}

<style>
	.icons {
		width: 100%;
		position: relative;
		display: grid;
		min-height: 100px;
		place-items: center;
		overflow: hidden;
		border-radius: 10px;
		background: var(--control);
	}
</style>
