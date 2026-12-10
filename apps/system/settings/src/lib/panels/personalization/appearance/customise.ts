import { commands, type CustomisePart } from '#lib/bindings.js';

const PARTS: Record<string, CustomisePart> = {
	colors: 'colour',
	taskbar: 'taskbar',
	wallpaper: 'wallpaper',
	lock: 'lock',
	themes: 'themes'
};

export const SETTINGS_SECTIONS = ['cursors', 'fonts'];

export const customise = (part: CustomisePart = '') => commands.appearanceCustomise({ part });

export const customiseSection = (section: string | null) => customise(PARTS[section?.split('/')[0] ?? ''] ?? '');
