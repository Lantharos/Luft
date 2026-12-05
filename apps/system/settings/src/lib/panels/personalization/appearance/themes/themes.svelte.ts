import { t } from '@luft/i18n';
import { Toasts } from '@luft/ui';
import { commands, events } from '#lib/bindings.js';
import type { Theme, Themes, Value } from '#lib/bindings.js';
import { KESTREL_SCHEMA, SettingsGroup } from '#lib/state/gsettings.svelte.js';

type Values = Record<string, Value>;

export type ThemeAction = 'rename' | 'duplicate' | 'export' | 'delete';

const INTERFACE = 'org.gnome.desktop.interface';
const SHUFFLE = 'wallpaper-shuffle';
const SCHEDULE = 'dark-schedule';
const COLOR_SCHEME = 'color-scheme';

const same = (first: Value | undefined, second: Value | undefined) => JSON.stringify(first) === JSON.stringify(second);

class ThemeStore {
	library = $state.raw<Themes | null>(null);
	offered = $state<string | null>(null);
	readonly toasts = new Toasts();
	#current = $state.raw<Record<string, SettingsGroup<Values>>>({});
	#started = false;

	get themes() {
		return this.library?.themes ?? [];
	}

	get applied(): Theme | null {
		return this.themes.find((theme) => theme.id === this.library?.applied) ?? null;
	}

	get selected(): Theme | null {
		return this.applied ?? this.themes.find((theme) => this.matches(theme)) ?? null;
	}

	get changed() {
		const applied = this.applied;
		return applied !== null && this.loaded && !this.matches(applied);
	}

	private get loaded() {
		return Object.values(this.#current).every((group) => group.loaded);
	}

	start() {
		if (this.#started) return;
		this.#started = true;
		events.appearanceThemes((library) => this.receive(library));
		void commands.appearanceThemes().then((library) => this.receive(library));
	}

	private receive(library: Themes) {
		const current = { ...this.#current };
		for (const [schema, keys] of Object.entries(library.keys)) current[schema] ??= new SettingsGroup<Values>(schema, keys);
		this.#current = current;
		this.library = library;
	}

	matches(theme: Theme) {
		if (!this.library || !this.loaded) return false;
		return Object.entries(theme.settings).every(([schema, values]) => {
			const ignored = this.ignored(theme, schema);
			const current = this.#current[schema]?.values ?? {};
			return Object.entries(values).every(([key, value]) => ignored.includes(key) || same(current[key], value));
		});
	}

	private ignored(theme: Theme, schema: string) {
		const kestrel = theme.settings[KESTREL_SCHEMA] ?? {};
		const ignored = kestrel[SHUFFLE] ? [...(this.library?.shuffled[schema] ?? [])] : [];
		if (schema === INTERFACE && (kestrel[SCHEDULE] ?? 'off') !== 'off') ignored.push(COLOR_SCHEME);
		return ignored;
	}

	private async attempt<T>(work: () => Promise<T>): Promise<T | undefined> {
		try {
			return await work();
		} catch (error) {
			this.toasts.fail(error);
		}
	}

	apply(theme: Theme) {
		return this.attempt(async () => {
			const before = await commands.appearanceThemeApply({ id: theme.id });
			this.toasts.show(t('settings-themes-applied', { name: theme.name }), {
				action: { label: t('settings-themes-undo'), run: () => this.attempt(() => commands.appearanceThemeRestore(before)) }
			});
		});
	}

	save(name: string) {
		return this.attempt(() => commands.appearanceThemeSave({ name }));
	}

	update(theme: Theme) {
		return this.attempt(() => commands.appearanceThemeUpdate({ id: theme.id }));
	}

	rename(theme: Theme, name: string) {
		return this.attempt(() => commands.appearanceThemeRename({ id: theme.id, name }));
	}

	duplicate(theme: Theme) {
		return this.attempt(() => commands.appearanceThemeDuplicate({ id: theme.id }));
	}

	delete(theme: Theme) {
		return commands.appearanceThemeDelete({ id: theme.id });
	}

	export(theme: Theme) {
		return this.attempt(async () => {
			if (await commands.appearanceThemeExport({ id: theme.id })) this.toasts.show(t('settings-themes-exported', { name: theme.name }));
		});
	}

	import() {
		return this.attempt(() => commands.appearanceThemeImport());
	}

	offer(path: string) {
		this.offered = path;
	}

	install(path: string) {
		return this.attempt(async () => {
			await commands.appearanceThemeInstall({ path });
			this.offered = null;
		});
	}

	fromWallpaper(path: string, name: string) {
		return this.attempt(async () => {
			await commands.appearanceThemeFromWallpaper({ path, name });
			this.toasts.show(t('settings-themes-added', { name }));
		});
	}
}

export const themes = new ThemeStore();
