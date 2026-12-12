import { i18n } from '@luft/i18n';

export const seconds = (value: number) =>
	new Intl.NumberFormat(i18n.formats, { style: 'unit', unit: 'second', unitDisplay: 'narrow', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
