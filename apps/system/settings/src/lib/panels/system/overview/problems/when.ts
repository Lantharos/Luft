import { i18n } from '@luft/i18n';

export const problemTime = (seconds: number) =>
	new Intl.DateTimeFormat(i18n.formats, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(seconds * 1000);
