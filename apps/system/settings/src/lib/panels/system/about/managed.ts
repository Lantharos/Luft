import { t } from '@luft/i18n';
import { longDuration } from '@luft/ui';
import type { AppSource, Policy, SignInWay, UsbProtectionMode } from '#lib/bindings.js';

const SOURCES: Record<AppSource, string> = {
	'schelf-store': 'schelf.store',
	flathub: 'Flathub',
	appimage: 'AppImage',
	ubuntu: 'Ubuntu'
};

const SCHEDULES = { daily: 'settings-managed-updates-daily', weekly: 'settings-managed-updates-weekly', never: 'settings-managed-updates-never' };
const CHANNELS = { stable: 'settings-managed-channel-stable', nightly: 'settings-managed-channel-nightly' };
const NEARBY = { 'no-one': 'settings-managed-nearby-no-one', 'your-devices': 'settings-managed-nearby-your-devices', everyone: 'settings-managed-nearby-everyone' };
const CRASH_REPORTS = { always: 'settings-managed-crash-reports-always', never: 'settings-managed-crash-reports-never' };

const USB: Record<UsbProtectionMode, string> = {
	off: 'settings-managed-usb-off',
	'while-locked': 'settings-managed-usb-while-locked',
	'no-drives': 'settings-managed-usb-no-drives',
	'known-only': 'settings-managed-usb-known-only'
};

const WAYS: Record<SignInWay, string> = {
	'security-key': 'settings-managed-way-security-key',
	'smart-card': 'settings-managed-way-smart-card',
	fingerprint: 'settings-managed-way-fingerprint',
	password: 'settings-managed-way-password'
};
const TAKEN_OUT = { lock: 'settings-managed-taken-out-lock', 'sign-out': 'settings-managed-taken-out-sign-out' };
const ERASE = { everyone: 'settings-managed-erase-everyone', 'no-one': 'settings-managed-erase-no-one' };

const when = (decided: boolean, line: string) => (decided ? [t(line)] : []);
const counted = (items: unknown[], line: string) => (items.length ? [t(line, { count: items.length })] : []);
const ways = (listed: SignInWay[]) => new Intl.ListFormat(undefined, { type: 'disjunction' }).format(listed.map((way) => t(WAYS[way])));

function screen({ 'screen-lock': lock }: Policy): string[] {
	const off = lock['screen-off'];
	const after = lock['lock-after'];
	return [
		...(lock.enabled == null ? [] : [t(lock.enabled ? 'settings-managed-lock-on' : 'settings-managed-lock-off')]),
		...(off == null ? [] : [off ? t('settings-managed-screen-off', { duration: longDuration(off) }) : t('settings-managed-screen-stays-on')]),
		...(after == null ? [] : [after ? t('settings-managed-lock-after', { duration: longDuration(after) }) : t('settings-managed-lock-at-once')])
	];
}

function updates({ updates }: Policy): string[] {
	return [
		...(updates.schedule ? [t(SCHEDULES[updates.schedule])] : []),
		...(updates.download == null ? [] : [t(updates.download ? 'settings-managed-download-on' : 'settings-managed-download-off')]),
		...(updates.channel ? [t(CHANNELS[updates.channel])] : [])
	];
}

function software({ software, developer, extensions, encryption }: Policy): string[] {
	const sources = software['app-sources'];
	const list = new Intl.ListFormat(undefined, { type: 'disjunction' });
	return [
		...when(!software['system-packages'], 'settings-managed-system-packages'),
		...when(!software['package-sources'], 'settings-managed-package-sources'),
		...(sources ? [sources.length ? t('settings-managed-app-sources', { sources: list.format(sources.map((source) => SOURCES[source])) }) : t('settings-managed-no-apps')] : []),
		...(developer.tools == null ? [] : [t(developer.tools ? 'settings-managed-developer-on' : 'settings-managed-developer-off')]),
		...when(!extensions.unreviewed, 'settings-managed-unreviewed-extensions'),
		...when(encryption.required, 'settings-managed-encryption')
	];
}

function access({ firewall, accounts, 'remote-login': remote, 'nearby-sharing': nearby, 'crash-reports': crashes }: Policy): string[] {
	return [
		...when(!firewall['home-networks'], 'settings-managed-home-networks'),
		...when(!firewall['public-access'], 'settings-managed-public-access'),
		...when(!firewall['open-ports'], 'settings-managed-open-ports'),
		...when(!accounts.add || !accounts.administrators, 'settings-managed-accounts'),
		...when(!accounts['automatic-sign-in'], 'settings-managed-automatic-sign-in'),
		...when(!remote.allowed, 'settings-managed-remote-login-off'),
		...when(remote.allowed && !remote.passwords, 'settings-managed-remote-login-keys'),
		...(nearby['visible-to'] ? [t(NEARBY[nearby['visible-to']])] : []),
		...(crashes.send ? [t(CRASH_REPORTS[crashes.send])] : [])
	];
}

function signIn({ 'sign-in': signIn }: Policy): string[] {
	const taken = signIn['taken-out'];
	return [
		...(signIn.ways ? [t('settings-managed-sign-in-ways', { ways: ways(signIn.ways) })] : []),
		...when(!signIn['password-off'], 'settings-managed-password-stays'),
		...when(signIn['security-keys'] != null, 'settings-managed-security-keys'),
		...when(signIn['card-issuers'] != null, 'settings-managed-card-issuers'),
		...(taken ? [t(TAKEN_OUT[taken])] : []),
		...(signIn.administrators ? [t('settings-managed-administrators', { ways: ways(signIn.administrators) })] : [])
	];
}

function devices({ usb, erase, devices, 'screen-capture': capture }: Policy): string[] {
	return [
		...(usb.protection ? [t(USB[usb.protection])] : []),
		...when(usb['read-only'], 'settings-managed-usb-read-only'),
		...(erase.allowed === 'everyone' || erase.allowed === 'no-one' ? [t(ERASE[erase.allowed])] : []),
		...when(!devices.camera, 'settings-managed-camera'),
		...when(!devices.microphone, 'settings-managed-microphone'),
		...when(!devices.bluetooth, 'settings-managed-bluetooth'),
		...when(!capture.screenshots, 'settings-managed-screenshots'),
		...when(!capture.recording, 'settings-managed-recording')
	];
}

function setup({ network, certificates, printers, appearance, region, settings, apps }: Policy, language: (locale: string) => string): string[] {
	return [
		...counted([...network.wifi, ...network.profiles], 'settings-managed-networks'),
		...counted(certificates.authorities, 'settings-managed-certificates'),
		...counted(printers, 'settings-managed-printers'),
		...when(appearance.wallpaper != null, 'settings-managed-wallpaper'),
		...(region['time-zone'] ? [t('settings-managed-time-zone', { zone: region['time-zone'] })] : []),
		...(region.language ? [t('settings-managed-language', { language: language(region.language) })] : []),
		...counted(settings.hidden, 'settings-managed-hidden-settings'),
		...counted(apps.hidden, 'settings-managed-hidden-apps'),
		...counted(apps.blocked, 'settings-managed-blocked-apps'),
		...counted(apps.installed, 'settings-managed-installed-apps')
	];
}

function clock(time: string) {
	const [hours, minutes] = time.split(':').map(Number);
	return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(2000, 0, 1, hours, minutes));
}

function kiosk({ kiosk, 'one-app': oneApp }: Policy): string[] {
	const shows = kiosk.account && (kiosk.site || kiosk.app);
	const after = kiosk['reset-after'];
	const at = kiosk['reset-at'];
	return [
		...(shows
			? [
					kiosk.site
						? t('settings-managed-kiosk-site', { account: kiosk.account!, site: kiosk.site })
						: t('settings-managed-kiosk-app', { account: kiosk.account! }),
					...(after ? [t('settings-managed-kiosk-reset-after', { duration: longDuration(after) })] : []),
					...(at ? [t('settings-managed-kiosk-reset-at', { time: clock(at) })] : [])
				]
			: []),
		...counted(oneApp.accounts, 'settings-managed-one-app'),
		...(oneApp.accounts.length ? [t(oneApp['file-picker'] === 'off' ? 'settings-managed-one-app-files-off' : 'settings-managed-one-app-documents')] : [])
	];
}

/** Each setting the organization decided, in plain words; `language` names a locale. */
export const managed = (policy: Policy, language: (locale: string) => string): string[] => [
	...screen(policy),
	...updates(policy),
	...software(policy),
	...access(policy),
	...signIn(policy),
	...devices(policy),
	...setup(policy, language),
	...kiosk(policy)
];
