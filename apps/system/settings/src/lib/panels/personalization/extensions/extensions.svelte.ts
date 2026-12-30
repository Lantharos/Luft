import { commands, events } from '#lib/bindings.js';
import type { Extension, ExtensionSetting, ExtensionSettingValue, PageSection } from '#lib/bindings.js';

import { forAppearance, holds, shown, type Subpage } from '../../../../../../schelf/adler/extensions/visibility';
export { leftForAppearance, showing, shown, shownSections, subpageOf } from '../../../../../../schelf/adler/extensions/visibility';

export type Unreviewed = 'copy' | 'folder';

const WAIT_FOR_PERMISSION = { timeoutMs: 300_000 };

class Extensions {
	list = $state<Extension[] | null>(null);
	unavailable = $state(false);
	/** Whether this computer has the encrypted volume that extensions from schelf.store are kept on. */
	canBeAdded = $state(true);
	developerTools = $state(false);
	pages = $state<Record<string, PageSection[]>>({});
	#watching = false;
	#shownPages = new Set<string>();

	async load() {
		if (!this.#watching) {
			this.#watching = true;
			events.extensionsChanged((list) => {
				this.list = list;
				void this.readDeveloperTools();
				for (const id of this.#shownPages) void this.loadPage(id);
			});
			events.extensionsPageChanged((id) => {
				if (this.#shownPages.has(id)) void this.loadPage(id);
			});
		}
		void this.readDeveloperTools();
		void commands.extensionsCanBeAdded().then((can) => (this.canBeAdded = can));
		try {
			this.list = await commands.extensions();
		} catch {
			this.unavailable = true;
		}
	}

	async readDeveloperTools() {
		this.developerTools = (await commands.developerTools().catch(() => null)) ?? false;
	}

	find(id: string) {
		return this.list?.find((extension) => extension.id.toLowerCase() === id.toLowerCase()) ?? null;
	}

	setEnabled(extension: Extension, on: boolean) {
		extension.enabled = on;
		return on ? commands.extensionsEnable({ id: extension.id }) : commands.extensionsDisable({ id: extension.id });
	}

	set(extension: Extension, setting: ExtensionSetting, value: ExtensionSettingValue) {
		setting.value = value;
		return commands.extensionsSet({ id: extension.id, key: setting.key, value });
	}

	remove(extension: Extension) {
		return commands.extensionsRemove({ id: extension.id });
	}

	runUnreviewed({ id, path }: Extension, how: Unreviewed) {
		return how === 'copy'
			? commands.extensionsInstallCopy({ id, path }, WAIT_FOR_PERMISSION)
			: commands.extensionsRunFromFolder({ id, path }, WAIT_FOR_PERMISSION);
	}

	stopUnreviewed(extension: Extension) {
		return commands.extensionsStopUnreviewed({ id: extension.id });
	}

	reload(extension: Extension) {
		return commands.extensionsReload({ id: extension.id });
	}

	showPage(id: string) {
		this.#shownPages.add(id);
		void this.loadPage(id);
		return () => this.#shownPages.delete(id);
	}

	indexPages() {
		for (const extension of this.list ?? []) if (extension.state === 'running' && !(extension.id in this.pages)) void this.loadPage(extension.id);
	}

	async loadPage(id: string) {
		this.pages[id] = await commands.extensionsPage({ id }).catch(() => []);
	}

	act(extension: Extension, control: string, value: ExtensionSettingValue = true) {
		return commands.extensionsAct({ id: extension.id, control, value });
	}

	setShortcut(id: string, key: string, accelerators: string[] | null) {
		return commands.extensionsSetShortcut({ id, key, accelerators });
	}

	onPage(page: string) {
		return (this.list ?? []).flatMap((extension) => {
			const settings = extension.state === 'running' ? extension.settings.filter((setting) => setting.page === page && shown(extension, setting)) : [];
			return settings.length ? [{ extension, settings }] : [];
		});
	}
}

export const extensions = new Extensions();

/** Where a declared setting shows: on the extension's page, on one of its subpages, or nowhere when its page leaves it out. */
function placeOf(id: string, setting: ExtensionSetting): string | null {
	const sections = extensions.pages[id];
	const link = `extensions/${id.toLowerCase()}`;
	if (!sections?.length || sections.some((section) => holds(section.items, setting.key))) return link;
	const subpage = sections
		.flatMap((section) => section.items)
		.find((item): item is Subpage => item.type === 'page' && item.sections.some((section) => holds(section.items, setting.key)));
	if (subpage) return `${link}/${subpage.key}`;
	return forAppearance(setting) ? link : null;
}

export interface FoundOption {
	title: string;
	where: string;
	link: string;
}

export function searchOptions(query: string): FoundOption[] {
	const needle = query.trim().toLocaleLowerCase();
	return (extensions.list ?? []).flatMap((extension) => {
		if (extension.state !== 'running') return [];
		return extension.settings.flatMap((setting) => {
			const link = !setting.hidden && shown(extension, setting) && setting.label.toLocaleLowerCase().includes(needle) ? placeOf(extension.id, setting) : null;
			return link ? [{ title: setting.label, where: extension.name, link }] : [];
		});
	});
}

