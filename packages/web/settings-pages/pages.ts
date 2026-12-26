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
	/** The Mochi symbol Start shows it with. */
	symbol: string;
	keywords: string[];
	copilotKey?: string;
}

interface Search {
	keywords?: string[];
	copilotKey?: string;
}

export type Translate = (id: string) => string;

const page = <Id extends PageId>(id: Id, title: string, symbol: string, { keywords = [title], copilotKey }: Search = {}): Page<Id> => ({
	id,
	title,
	symbol,
	keywords,
	copilotKey
});

export const PANEL_PAGES: Page<PanelId>[][] = [
	[
		page('network', 'settings-page-network', 'network-wireless'),
		page('bluetooth', 'settings-page-bluetooth', 'bluetooth-active'),
		page('post', 'settings-page-post', 'post')
	],
	[
		page('display', 'settings-page-display', 'video-display'),
		page('sound', 'settings-page-sound', 'audio-speakers'),
		page('power', 'settings-page-power', 'battery-full-charging'),
		page('input', 'settings-page-input', 'input-keyboard', {
			keywords: ['settings-page-keyboard', 'settings-page-mouse'],
			copilotKey: 'settings-page-keyboard'
		}),
		page('pen', 'settings-page-pen', 'input-tablet'),
		page('printers', 'settings-page-printers', 'printer')
	],
	[
		page('appearance', 'settings-page-appearance', 'preferences-desktop-appearance', {
			keywords: ['settings-page-appearance', 'settings-page-fonts', 'settings-page-cursors']
		}),
		page('windows', 'settings-page-windows', 'focus-windows', { keywords: ['settings-page-windows', 'settings-page-tiling'] }),
		page('extensions', 'settings-page-extensions', 'application-x-addon'),
		page('accessibility', 'settings-page-accessibility', 'preferences-desktop-accessibility')
	],
	[page('privacy', 'settings-page-privacy', 'preferences-system-privacy'), page('security', 'settings-page-security', 'security-high')],
	[
		page('apps', 'settings-page-apps', 'view-app-grid'),
		page('accounts', 'settings-page-accounts', 'system-users', { keywords: ['settings-page-users', 'settings-page-accounts'] }),
		page('language', 'settings-page-language', 'preferences-desktop-locale', { keywords: ['settings-page-region', 'settings-page-datetime'] }),
		page('system', 'settings-page-system', 'software-update-available', { keywords: ['settings-page-updates', 'settings-page-about'] })
	]
];

export const SUBPAGES: Page<SubpageId>[] = [
	page('network/wifi', 'settings-page-wifi', 'network-wireless', { keywords: [] }),
	page('network/ethernet', 'settings-page-ethernet', 'network-wired', { keywords: [] }),
	page('network/vpn', 'settings-page-vpn', 'network-vpn', { keywords: [] }),
	page('network/firewall', 'settings-page-firewall', 'security-high'),
	page('network/proxy', 'settings-page-proxy', 'preferences-system-network-proxy', { keywords: [] }),
	page('sound/custom', 'settings-page-custom-sounds', 'audio-x-generic'),
	page('input/shortcuts', 'settings-page-shortcuts', 'preferences-desktop-keyboard-shortcuts', { keywords: [] }),
	page('input/dictation', 'settings-page-dictation', 'audio-input-microphone', { copilotKey: 'settings-page-dictation' }),
	page('appearance/wallpaper', 'settings-page-wallpaper', 'preferences-desktop-wallpaper'),
	page('appearance/colors', 'settings-page-colors', 'preferences-color', { keywords: ['settings-page-colors', 'settings-page-corners'] }),
	page('appearance/taskbar', 'settings-page-taskbar', 'user-desktop', { keywords: ['settings-page-taskbar', 'settings-page-gust'] }),
	page('appearance/themes', 'settings-page-themes', 'preferences-desktop-appearance'),
	page('appearance/lock', 'settings-page-lock', 'system-lock-screen'),
	page('privacy/sharing', 'settings-page-sharing', 'video-display'),
	page('security/encryption', 'settings-page-encryption', 'drive-harddisk', { keywords: [] }),
	page('security/keyring', 'settings-page-keyring', 'dialog-password', { keywords: [] }),
	page('security/remote-login', 'settings-page-remote-login', 'utilities-terminal'),
	page('accounts/login', 'settings-page-login', 'system-lock-screen'),
	page('accounts/add', 'settings-page-add-account', 'list-add'),
	page('system/update-settings', 'settings-page-update-settings', 'software-update-available')
];

export const PAGES: Page[] = [...PANEL_PAGES.flat(), ...SUBPAGES];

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
