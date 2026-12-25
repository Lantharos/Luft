export type PanelId =
	| 'network'
	| 'bluetooth'
	| 'post'
	| 'display'
	| 'sound'
	| 'power'
	| 'input'
	| 'pen'
	| 'printers'
	| 'appearance'
	| 'windows'
	| 'accessibility'
	| 'extensions'
	| 'apps'
	| 'privacy'
	| 'security'
	| 'accounts'
	| 'language'
	| 'system';

export type SubpageId =
	| 'network/wifi'
	| 'network/ethernet'
	| 'network/vpn'
	| 'network/firewall'
	| 'network/proxy'
	| 'sound/custom'
	| 'input/shortcuts'
	| 'input/dictation'
	| 'appearance/wallpaper'
	| 'appearance/colors'
	| 'appearance/taskbar'
	| 'appearance/themes'
	| 'appearance/lock'
	| 'privacy/sharing'
	| 'security/encryption'
	| 'security/keyring'
	| 'security/remote-login'
	| 'accounts/login'
	| 'accounts/add'
	| 'system/update-settings';

export type PageId = PanelId | SubpageId;

export interface Page<Id extends PageId = PageId> {
	id: Id;
	title: string;
	keywords: string[];
	copilotKey?: string;
}

interface Search {
	keywords?: string[];
	copilotKey?: string;
}

export type Translate = (id: string) => string;

const page = <Id extends PageId>(id: Id, title: string, { keywords = [title], copilotKey }: Search = {}): Page<Id> => ({
	id,
	title,
	keywords,
	copilotKey
});

export const PANEL_PAGES: Page<PanelId>[][] = [
	[
		page('network', 'settings-page-network'),
		page('bluetooth', 'settings-page-bluetooth'),
		page('post', 'settings-page-post')
	],
	[
		page('display', 'settings-page-display'),
		page('sound', 'settings-page-sound'),
		page('power', 'settings-page-power'),
		page('input', 'settings-page-input', {
			keywords: ['settings-page-keyboard', 'settings-page-mouse'],
			copilotKey: 'settings-page-keyboard'
		}),
		page('pen', 'settings-page-pen'),
		page('printers', 'settings-page-printers')
	],
	[
		page('appearance', 'settings-page-appearance', {
			keywords: ['settings-page-appearance', 'settings-page-fonts', 'settings-page-cursors']
		}),
		page('windows', 'settings-page-windows', { keywords: ['settings-page-windows', 'settings-page-tiling'] }),
		page('extensions', 'settings-page-extensions'),
		page('accessibility', 'settings-page-accessibility')
	],
	[page('privacy', 'settings-page-privacy'), page('security', 'settings-page-security')],
	[
		page('apps', 'settings-page-apps'),
		page('accounts', 'settings-page-accounts', { keywords: ['settings-page-users', 'settings-page-accounts'] }),
		page('language', 'settings-page-language', { keywords: ['settings-page-region', 'settings-page-datetime'] }),
		page('system', 'settings-page-system', { keywords: ['settings-page-updates', 'settings-page-about'] })
	]
];

export const SUBPAGES: Page<SubpageId>[] = [
	page('network/wifi', 'settings-page-wifi', { keywords: [] }),
	page('network/ethernet', 'settings-page-ethernet', { keywords: [] }),
	page('network/vpn', 'settings-page-vpn', { keywords: [] }),
	page('network/firewall', 'settings-page-firewall'),
	page('network/proxy', 'settings-page-proxy', { keywords: [] }),
	page('sound/custom', 'settings-page-custom-sounds'),
	page('input/shortcuts', 'settings-page-shortcuts', { keywords: [] }),
	page('input/dictation', 'settings-page-dictation', { copilotKey: 'settings-page-dictation' }),
	page('appearance/wallpaper', 'settings-page-wallpaper'),
	page('appearance/colors', 'settings-page-colors', { keywords: ['settings-page-colors', 'settings-page-corners'] }),
	page('appearance/taskbar', 'settings-page-taskbar', { keywords: ['settings-page-taskbar', 'settings-page-gust'] }),
	page('appearance/themes', 'settings-page-themes'),
	page('appearance/lock', 'settings-page-lock'),
	page('privacy/sharing', 'settings-page-sharing'),
	page('security/encryption', 'settings-page-encryption', { keywords: [] }),
	page('security/keyring', 'settings-page-keyring', { keywords: [] }),
	page('security/remote-login', 'settings-page-remote-login'),
	page('accounts/login', 'settings-page-login'),
	page('accounts/add', 'settings-page-add-account'),
	page('system/update-settings', 'settings-page-update-settings')
];

export const PAGES: Page[] = [...PANEL_PAGES.flat(), ...SUBPAGES];

export const pageTitle = (page: Page, t: Translate) => t(page.title);

const terms = (text: string) =>
	text
		.split(',')
		.map((term) => term.trim())
		.filter(Boolean);

const keywordsIn = (page: Page, copilotKey: boolean, t: Translate) => [
	...page.keywords.flatMap((source) => [...(source === page.title ? [] : [t(source)]), ...terms(t(`${source}.keywords`))]),
	...(copilotKey && page.copilotKey ? terms(t(`${page.copilotKey}.copilot-key`)) : [])
];

export function pageKeywords(page: Page, copilotKey: boolean, t: Translate, english?: Translate): string[] {
	const keywords = keywordsIn(page, copilotKey, t);
	return english ? [...keywords, english(page.title), ...keywordsIn(page, copilotKey, english)] : keywords;
}
