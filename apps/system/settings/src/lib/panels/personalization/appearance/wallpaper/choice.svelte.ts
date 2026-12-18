import { t } from '@luft/i18n';
import { commands } from '#lib/bindings.js';
import type { Focus, Wallpaper } from '#lib/bindings.js';
import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
import { CENTER, pathToUri, uriToPath } from './api';

type Background = {
	'picture-uri': string;
	'picture-uri-dark': string;
	'picture-options': string;
};
type Kestrel = {
	'live-wallpaper': string;
	'live-wallpaper-dark': string;
	'wallpaper-focus': Focus;
	'wallpaper-focus-dark': Focus;
	'wallpaper-focus-chosen': Record<string, Focus>;
	'wallpaper-shuffle': string;
};

export function useWallpaperChoice() {
	const background = useSettings<Background>('org.gnome.desktop.background', ['picture-uri', 'picture-uri-dark', 'picture-options']);
	const kestrel = useSettings<Kestrel>(KESTREL_SCHEMA, ['live-wallpaper', 'live-wallpaper-dark', 'wallpaper-focus', 'wallpaper-focus-dark', 'wallpaper-focus-chosen', 'wallpaper-shuffle']);
	const desktop = useSettings<{ 'color-scheme': string }>('org.gnome.desktop.interface', ['color-scheme']);

	let target = $state('both');
	let dark = $derived(target === 'both' ? desktop.values['color-scheme'] === 'prefer-dark' : target === 'dark');
	let sides = $derived(target === 'both' ? [false, true] : [dark]);
	let latest = 0;
	let pictureKey = $derived<'picture-uri' | 'picture-uri-dark'>(dark ? 'picture-uri-dark' : 'picture-uri');
	let liveKey = $derived<'live-wallpaper' | 'live-wallpaper-dark'>(dark ? 'live-wallpaper-dark' : 'live-wallpaper');
	let focusKey = $derived<'wallpaper-focus' | 'wallpaper-focus-dark'>(dark ? 'wallpaper-focus-dark' : 'wallpaper-focus');
	let live = $derived(kestrel.values[liveKey] ?? '');
	let currentUri = $derived(live || (background.values[pictureKey] ?? ''));
	let current = $derived(uriToPath(currentUri));
	let focus = $derived(kestrel.values[focusKey] ?? CENTER);
	let chosen = $derived(kestrel.values['wallpaper-focus-chosen'] ?? {});

	return {
		get target() {
			return target;
		},
		setTarget(mode: string) {
			target = mode;
		},
		get current() {
			return current;
		},
		get currentWallpaper(): Wallpaper {
			return { path: current, name: t('settings-appearance-wallpaper-current'), live: !!live };
		},
		get focus() {
			return focus;
		},
		get fit() {
			return background.values['picture-options'] ?? 'zoom';
		},
		setFit: (fit: string) => background.set('picture-options', fit),
		focusOf(wallpaper: Wallpaper): Focus | undefined {
			return wallpaper.path === current ? focus : chosen[pathToUri(wallpaper.path)];
		},
		async choose(wallpaper: Wallpaper) {
			const version = ++latest;
			const modes = sides;
			const uri = pathToUri(wallpaper.path);
			const position = chosen[uri] ?? (await commands.appearanceWallpaperFocus({ path: wallpaper.path }));
			if (version !== latest) return;
			if (kestrel.values['wallpaper-shuffle']) await kestrel.set('wallpaper-shuffle', '');
			for (const night of modes) {
				if (!wallpaper.live) await background.set(night ? 'picture-uri-dark' : 'picture-uri', uri);
				await kestrel.set(night ? 'live-wallpaper-dark' : 'live-wallpaper', wallpaper.live ? uri : '');
				await kestrel.set(night ? 'wallpaper-focus-dark' : 'wallpaper-focus', position);
			}
		},
		async reposition(position: Focus) {
			const uri = currentUri;
			for (const night of sides) {
				const other = kestrel.values[night ? 'live-wallpaper-dark' : 'live-wallpaper'] || background.values[night ? 'picture-uri-dark' : 'picture-uri'];
				if (other === uri) await kestrel.set(night ? 'wallpaper-focus-dark' : 'wallpaper-focus', position);
			}
			await kestrel.set('wallpaper-focus-chosen', { ...chosen, [uri]: position });
		}
	};
}

export type WallpaperChoice = ReturnType<typeof useWallpaperChoice>;
