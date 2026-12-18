import { t } from '@luft/i18n';
import { commands, events } from '#lib/bindings.js';
import type { Library, Wallpaper, WallpaperGroup as Group } from '#lib/bindings.js';

export interface WallpaperGroup extends Group {
	id: string;
}

export interface WallpaperFolder {
	path: string;
	name: string;
}

class WallpaperLibrary {
	#found = $state.raw<Library | null>(null);
	#listening = false;

	#hasOwn = $derived(!!this.#found && (this.#found.wallpapers.length > 0 || this.#found.groups.length > 0));
	#own = $derived((this.#found?.groups ?? []).map((group) => ({ id: `folder:${group.name}`, ...group })));
	#system = $derived((this.#found?.system ?? []).map((group) => ({ id: `system:${group.name}`, ...group })));

	get loaded() {
		return this.#found !== null;
	}

	get loose(): Wallpaper[] {
		if (!this.#found) return [];
		return this.#hasOwn ? this.#found.wallpapers : (this.#system[0]?.wallpapers ?? []);
	}

	get groups(): WallpaperGroup[] {
		return this.#hasOwn ? [...this.#own, ...this.#system] : this.#system.slice(1);
	}

	get folders(): WallpaperFolder[] {
		if (!this.#found) return [];
		const loose = this.#found.wallpapers.length ? [{ path: this.#found.folder, name: t('settings-appearance-wallpaper-yours') }] : [];
		return [...loose, ...this.#own, ...this.#system];
	}

	get empty() {
		return this.loaded && this.loose.length === 0 && this.groups.length === 0;
	}

	includes(path: string) {
		return this.loose.some((wallpaper) => wallpaper.path === path) || this.groups.some((group) => group.wallpapers.some((wallpaper) => wallpaper.path === path));
	}

	group(id: string) {
		return this.groups.find((group) => group.id === id);
	}

	load() {
		if (this.#listening) return;
		this.#listening = true;
		events.appearanceWallpapers((found) => (this.#found = found));
		void commands.appearanceWallpapers().then((found) => (this.#found = found));
	}
}

export const wallpaperLibrary = new WallpaperLibrary();
