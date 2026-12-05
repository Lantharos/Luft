export type GustLook = 'panel' | 'palette';
export type WebSearch = 'duckduckgo' | 'google' | 'bing' | 'brave' | 'ecosia' | 'startpage' | 'kagi';

export const GUST_LOOKS: { value: GustLook; label: string }[] = [
	{ value: 'panel', label: 'settings-gust-look-panel' },
	{ value: 'palette', label: 'settings-gust-look-palette' }
];

export const WEB_SEARCH: { value: WebSearch; label: string }[] = [
	{ value: 'duckduckgo', label: 'DuckDuckGo' },
	{ value: 'google', label: 'Google' },
	{ value: 'bing', label: 'Bing' },
	{ value: 'brave', label: 'Brave Search' },
	{ value: 'ecosia', label: 'Ecosia' },
	{ value: 'startpage', label: 'Startpage' },
	{ value: 'kagi', label: 'Kagi' }
];
