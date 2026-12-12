import Wifi from '@luft/symbols/icons/wifi';
import WifiLow from '@luft/symbols/icons/wifi-low';
import WifiZero from '@luft/symbols/icons/wifi-zero';
import { i18n, t } from '@luft/i18n';
import { signalLevel, type Details, type Link, type Security, type SignalLevel } from '@luft/network';

export type DetailRow = [label: string, value: string];

const SECURITY_LABELS: Record<Security, string> = {
	open: 'settings-network-security-open',
	owe: 'settings-network-security-owe',
	wep: 'settings-network-security-wep',
	psk: 'settings-network-security-psk',
	sae: 'settings-network-security-sae',
	enterprise: 'settings-network-security-enterprise'
};

const LINK_LABELS: Record<Link, string> = {
	connected: 'settings-network-link-connected',
	connecting: 'settings-network-link-connecting',
	disconnected: 'settings-network-link-disconnected',
	unplugged: 'settings-network-link-unplugged'
};

export const securityLabel = (security: Security) => t(SECURITY_LABELS[security]);
export const linkLabel = (link: Link) => t(LINK_LABELS[link]);
export const isSecured = (security: Security) => security !== 'open' && security !== 'owe';

const SIGNAL_ICONS: Record<SignalLevel, typeof Wifi> = { excellent: Wifi, good: Wifi, ok: WifiLow, weak: WifiZero, none: WifiZero };

const SIGNAL_LABELS: Record<SignalLevel, string> = {
	excellent: 'settings-network-signal-excellent',
	good: 'settings-network-signal-good',
	ok: 'settings-network-signal-fair',
	weak: 'settings-network-signal-weak',
	none: 'settings-network-signal-weak'
};

export const signalIcon = (strength: number) => SIGNAL_ICONS[signalLevel(strength)];
export const signalLabel = (strength: number) => t(SIGNAL_LABELS[signalLevel(strength)]);

function speedFormat(megabits: number) {
	const gigabits = megabits >= 1000;
	const unit = gigabits ? 'gigabit-per-second' : 'megabit-per-second';
	return { format: new Intl.NumberFormat(i18n.formats, { style: 'unit', unit }), amount: gigabits ? megabits / 1000 : megabits };
}

export function speedLabel(megabits: number) {
	const { format, amount } = speedFormat(megabits);
	return format.format(amount);
}

export function speedParts(megabits: number) {
	const { format, amount } = speedFormat(megabits);
	const parts = format.formatToParts(amount);
	const join = (unit: boolean) =>
		parts
			.filter((part) => (part.type === 'unit') === unit && part.type !== 'literal')
			.map((part) => part.value)
			.join('');
	return { value: join(false), unit: join(true) };
}

function channelOf(frequency: number) {
	if (frequency >= 5925) return { band: 6, channel: (frequency - 5950) / 5 };
	if (frequency >= 4900) return { band: 5, channel: (frequency - 5000) / 5 };
	return { band: 2.4, channel: frequency === 2484 ? 14 : (frequency - 2407) / 5 };
}

export const bandParts = (frequency: number) => {
	const { band, channel } = channelOf(frequency);
	return { value: new Intl.NumberFormat(i18n.formats).format(band), unit: t('settings-network-band-channel', { channel }) };
};

export const radioBand = (frequency: number) => t('settings-network-radio-band', { band: channelOf(frequency).band });

export function detailRows(details: Details): DetailRow[] {
	const rows: DetailRow[] = [];
	if (details.ipv4.length) rows.push([t('settings-network-detail-ipv4'), details.ipv4.join('\n')]);
	if (details.ipv6.length) rows.push([t('settings-network-detail-ipv6'), details.ipv6.join('\n')]);
	if (details.gateway) rows.push([t('settings-network-detail-router'), details.gateway]);
	if (details.dns.length) rows.push([t('settings-network-detail-dns'), details.dns.join('\n')]);
	if (details.mac) rows.push([t('settings-network-detail-mac'), details.mac]);
	return rows;
}

const RATE_UNITS: [least: number, unit: string, divisor: number][] = [
	[1e9, 'gigabit-per-second', 1e9],
	[1e6, 'megabit-per-second', 1e6],
	[0, 'kilobit-per-second', 1e3]
];

export function rateLabel(bytesPerSecond: number) {
	const bits = bytesPerSecond * 8;
	const [, unit, divisor] = RATE_UNITS.find(([least]) => bits >= least)!;
	const digits = bits >= 1e6 && bits < 1e8 ? 1 : 0;
	return new Intl.NumberFormat(i18n.formats, { style: 'unit', unit, maximumFractionDigits: digits }).format(bits / divisor);
}
