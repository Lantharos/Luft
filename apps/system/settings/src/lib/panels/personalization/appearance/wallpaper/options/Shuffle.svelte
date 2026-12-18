<script lang="ts">
	import { t } from '@luft/i18n';
	import SkipForward from '@luft/symbols/icons/skip-forward';
	import { IconButton, Row, Select } from '@luft/ui';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { wallpaperLibrary } from '../library.svelte';

	type Shuffle = { 'wallpaper-shuffle': string; 'wallpaper-shuffle-every': number; 'wallpaper-shuffled': number };

	const kestrel = useSettings<Shuffle>(KESTREL_SCHEMA, ['wallpaper-shuffle', 'wallpaper-shuffle-every', 'wallpaper-shuffled']);
	const MINUTES = [5, 15, 60, 180, 1440];

	let folder = $derived(kestrel.values['wallpaper-shuffle'] ?? '');
	let folders = $derived([
		{ value: '', label: t('settings-appearance-wallpaper-shuffle-off') },
		...wallpaperLibrary.folders.map(({ path, name }) => ({ value: path, label: name }))
	]);
	let every = $derived(
		MINUTES.map((minutes) => ({
			value: minutes,
			label: minutes < 60 ? t('settings-appearance-wallpaper-shuffle-minutes', { minutes }) : t('settings-appearance-wallpaper-shuffle-hours', { hours: minutes / 60 })
		}))
	);

	const next = () => kestrel.set('wallpaper-shuffled', 0);

	async function shuffleFrom(path: string) {
		await kestrel.set('wallpaper-shuffle', path);
		if (path) await next();
	}
</script>

<Row title={t('settings-appearance-wallpaper-shuffle')} description={t('settings-appearance-wallpaper-shuffle-description')}>
	<Select label={t('settings-appearance-wallpaper-shuffle')} options={folders} value={folder} onchange={shuffleFrom} />
</Row>
{#if folder}
	<Row title={t('settings-appearance-wallpaper-shuffle-every')}>
		<IconButton icon={SkipForward} label={t('settings-appearance-wallpaper-shuffle-next')} onclick={next} />
		<Select label={t('settings-appearance-wallpaper-shuffle-every')} options={every} value={kestrel.values['wallpaper-shuffle-every'] ?? 60} onchange={(minutes) => kestrel.set('wallpaper-shuffle-every', minutes)} />
	</Row>
{/if}
