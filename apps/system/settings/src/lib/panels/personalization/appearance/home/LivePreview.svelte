<script lang="ts">
	import { t } from '@luft/i18n';
	import { appearance } from '@luft/ui';
	import { EDGES } from '@luft/ui/taskbar';
	import { commands } from '#lib/bindings.js';
	import type { App, Value } from '#lib/bindings.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import { useScreenShape } from '../wallpaper/screen.svelte.js';
	import { GLASS_SCHEMA } from '../glass/glass.js';
	import DesktopScene from '../scene/DesktopScene.svelte';
	import { BAR_KEYS, barSchema } from '../taskbar/bars.svelte';
	import { accentOf, sceneOf } from '../scene/scene';

	type Values = Record<string, Value>;

	const PREVIEW_APPS = 5;
	const INTERFACE = 'org.gnome.desktop.interface';

	const groups: Record<string, { values: Values }> = {
		[INTERFACE]: useSettings<Values>(INTERFACE, ['color-scheme']),
		[GLASS_SCHEMA]: useSettings<Values>(GLASS_SCHEMA, ['material', 'rina-frost']),
		[KESTREL_SCHEMA]: useSettings<Values>(KESTREL_SCHEMA, [
			'wallpaper-focus',
			'wallpaper-focus-dark',
			'pure-black',
			'rounded-window-corners',
			'accent',
			'accent-color',
			'taskbar-arrangement',
			'taskbar-shown',
			'taskbar-gust-button',
			'favorite-apps'
		]),
		...Object.fromEntries(EDGES.map((edge) => [barSchema(edge), useSettings<Values>(barSchema(edge), BAR_KEYS)]))
	};
	const wallpaper = currentWallpaper();
	const screen = useScreenShape();

	let installed = $state<App[]>([]);
	let scene = $derived(sceneOf((schema, key) => groups[schema].values[key], wallpaper.url));
	let apps = $derived.by(() => {
		const byId = new Map(installed.map((app) => [app.id, app]));
		const pinned = ((groups[KESTREL_SCHEMA].values['favorite-apps'] as string[] | undefined) ?? []).flatMap((id) => byId.get(id) ?? []);
		return [...new Set([...pinned, ...installed])].slice(0, PREVIEW_APPS);
	});

	void commands.appsInstalled().then((apps) => (installed = apps));
</script>

<div class="preview" role="img" aria-label={t('settings-appearance-preview')}>
	<DesktopScene {scene} accent={accentOf(scene, appearance.wallpaperAccent)} shape={screen.aspect} {apps} />
</div>

<style>
	.preview {
		overflow: hidden;
		border-radius: 18px;
		background: var(--control);
	}
</style>
