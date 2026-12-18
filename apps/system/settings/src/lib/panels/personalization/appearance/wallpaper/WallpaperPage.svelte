<script lang="ts">
	import { t } from '@luft/i18n';
	import { app } from '#lib/state/app.svelte.js';
	import { Section, Segmented } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { useWallpaperChoice } from './choice.svelte';
	import WallpaperGrid from './grid/WallpaperGrid.svelte';
	import { wallpaperLibrary } from './library.svelte';
	import { useScreenShape } from './screen.svelte.js';
	import WallpaperPanel from './WallpaperPanel.svelte';

	let group = $derived(app.section?.split('/')[1]);
	const onopen = (name: string | null) => (app.section = name ? 'wallpaper/' + encodeURIComponent(name) : 'wallpaper');
	const onclose = () => (app.section = null);

	const choice = useWallpaperChoice();
	const screen = useScreenShape();

	let opened = $derived(group ? wallpaperLibrary.group(decodeURIComponent(group)) : undefined);

	wallpaperLibrary.load();
</script>

{#snippet actions()}
	<Segmented
		label={t('settings-wallpaper-for')}
		options={[
			{ value: 'both', label: t('settings-wallpaper-both') },
			{ value: 'light', label: t('settings-appearance-style-light') },
			{ value: 'dark', label: t('settings-appearance-style-dark') }
		]}
		value={choice.target}
		onchange={choice.setTarget}
	/>
{/snippet}

{#if opened}
	<SubPage {actions} title={opened.name} onclose={() => onopen(null)}>
		<Section>
			<WallpaperGrid wallpapers={opened.wallpapers} {choice} shape={screen.aspect} />
		</Section>
	</SubPage>
{:else}
	<SubPage {actions} title={t('settings-page-wallpaper')} {onclose}>
		<WallpaperPanel {choice} shape={screen.aspect} {onopen} />
	</SubPage>
{/if}
