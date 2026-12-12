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
		page('network', 'settings-page-network', 'network-wireless-symbolic'),
		page('bluetooth', 'settings-page-bluetooth', 'bluetooth-active-symbolic'),
		page('post', 'settings-page-post', 'post-symbolic')
	],
	[
		page('display', 'settings-page-display', 'video-display-symbolic'),
		page('sound', 'settings-page-sound', 'audio-speakers-symbolic'),
		page('power', 'settings-page-power', 'battery-full-charging-symbolic'),
		page('input', 'settings-page-input', 'input-keyboard-symbolic', {
			keywords: ['settings-page-keyboard', 'settings-page-mouse'],
			copilotKey: 'settings-page-keyboard'
		}),
		page('pen', 'settings-page-pen', 'input-tablet-symbolic'),
		page('printers', 'settings-page-printers', 'printer-symbolic')
	],
	[
		page('appearance', 'settings-page-appearance', 'preferences-desktop-appearance-symbolic', {
			keywords: ['settings-page-appearance', 'settings-page-fonts', 'settings-page-cursors']
		}),
		page('windows', 'settings-page-windows', 'focus-windows-symbolic', { keywords: ['settings-page-windows', 'settings-page-tiling'] }),
		page('extensions', 'settings-page-extensions', 'application-x-addon-symbolic'),
		page('accessibility', 'settings-page-accessibility', 'preferences-desktop-accessibility-symbolic')
	],
	[page('privacy', 'settings-page-privacy', 'preferences-system-privacy-symbolic'), page('security', 'settings-page-security', 'security-high-symbolic')],
	[
		page('apps', 'settings-page-apps', 'view-app-grid-symbolic'),
		page('accounts', 'settings-page-accounts', 'system-users-symbolic', { keywords: ['settings-page-users', 'settings-page-accounts'] }),
		page('language', 'settings-page-language', 'preferences-desktop-locale-symbolic', { keywords: ['settings-page-region', 'settings-page-datetime'] }),
		page('system', 'settings-page-system', 'software-update-available-symbolic', { keywords: ['settings-page-updates', 'settings-page-about'] })
	]
];

export const SUBPAGES: Page<SubpageId>[] = [
	page('network/wifi', 'settings-page-wifi', 'network-wireless-symbolic', { keywords: [] }),
	page('network/ethernet', 'settings-page-ethernet', 'network-wired-symbolic', { keywords: [] }),
	page('network/vpn', 'settings-page-vpn', 'network-vpn-symbolic', { keywords: [] }),
	page('network/firewall', 'settings-page-firewall', 'security-high-symbolic'),
	page('network/proxy', 'settings-page-proxy', 'preferences-system-network-proxy-symbolic', { keywords: [] }),
	page('sound/custom', 'settings-page-custom-sounds', 'audio-x-generic-symbolic'),
	page('input/shortcuts', 'settings-page-shortcuts', 'preferences-desktop-keyboard-shortcuts-symbolic', { keywords: [] }),
	page('input/dictation', 'settings-page-dictation', 'audio-input-microphone-symbolic', { copilotKey: 'settings-page-dictation' }),
	page('appearance/wallpaper', 'settings-page-wallpaper', 'preferences-desktop-wallpaper-symbolic'),
	page('appearance/colors', 'settings-page-colors', 'preferences-color-symbolic', { keywords: ['settings-page-colors', 'settings-page-corners'] }),
	page('appearance/taskbar', 'settings-page-taskbar', 'user-desktop-symbolic', { keywords: ['settings-page-taskbar', 'settings-page-gust'] }),
	page('appearance/themes', 'settings-page-themes', 'preferences-desktop-appearance-symbolic'),
	page('appearance/lock', 'settings-page-lock', 'system-lock-screen-symbolic'),
	page('privacy/sharing', 'settings-page-sharing', 'video-display-symbolic'),
	page('security/encryption', 'settings-page-encryption', 'drive-harddisk-symbolic', { keywords: [] }),
	page('security/keyring', 'settings-page-keyring', 'dialog-password-symbolic', { keywords: [] }),
	page('security/remote-login', 'settings-page-remote-login', 'utilities-terminal-symbolic'),
	page('accounts/login', 'settings-page-login', 'system-lock-screen-symbolic'),
	page('accounts/add', 'settings-page-add-account', 'list-add-symbolic'),
	page('system/update-settings', 'settings-page-update-settings', 'software-update-available-symbolic')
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
