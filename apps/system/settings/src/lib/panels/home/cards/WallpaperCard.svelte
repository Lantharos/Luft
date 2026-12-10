<script lang="ts">
	import Image from '@luft/symbols/icons/image';
	import { t } from '@luft/i18n';
	import { currentWallpaper, wallpaperName } from '#lib/panels/personalization/wallpaper/current.svelte.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import HomeCard from '../HomeCard.svelte';

	const wallpaper = currentWallpaper();
	const name = wallpaperName();
	const desktop = useSettings<{ 'color-scheme': string }>('org.gnome.desktop.interface', ['color-scheme']);

	let dark = $derived(desktop.values['color-scheme'] === 'prefer-dark');
</script>

<HomeCard
	icon={Image}
	tint="look"
	link="appearance"
	title={name.name}
	detail={dark ? t('settings-home-dark') : t('settings-home-light')}
	picture={wallpaper.url}
	size="large"
/>
