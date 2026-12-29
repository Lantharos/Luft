import type { AppSource, Policy, SignInWay, UsbProtectionMode } from './bridge/bindings';

const SOURCES: Record<AppSource, string> = {
	'schelf-store': 'schelf.store',
	flathub: 'Flathub',
	appimage: 'AppImage',
	ubuntu: 'Ubuntu'
};

const SCHEDULES = { daily: 'organization-managed-updates-daily', weekly: 'organization-managed-updates-weekly', never: 'organization-managed-updates-never' };
const CHANNELS = { stable: 'organization-managed-channel-stable', nightly: 'organization-managed-channel-nightly' };
const NEARBY = { 'no-one': 'organization-managed-nearby-no-one', 'your-devices': 'organization-managed-nearby-your-devices', everyone: 'organization-managed-nearby-everyone' };
const CRASH_REPORTS = { always: 'organization-managed-crash-reports-always', never: 'organization-managed-crash-reports-never' };

const USB: Record<UsbProtectionMode, string> = {
	off: 'organization-managed-usb-off',
	'while-locked': 'organization-managed-usb-while-locked',
	'no-drives': 'organization-managed-usb-no-drives',
	'known-only': 'organization-managed-usb-known-only'
};

const WAYS: Record<SignInWay, string> = {
	'security-key': 'organization-managed-way-security-key',
	'smart-card': 'organization-managed-way-smart-card',
	fingerprint: 'organization-managed-way-fingerprint',
	password: 'organization-managed-way-password'
};
const TAKEN_OUT = { lock: 'organization-managed-taken-out-lock', 'sign-out': 'organization-managed-taken-out-sign-out' };
const ERASE = { everyone: 'organization-managed-erase-everyone', 'no-one': 'organization-managed-erase-no-one' };

const tag = (locale: string) => locale.split(/[.@]/)[0].replace('_', '-');

/** A locale's language in its own words, such as Shqip for sq_AL. */
const languageName = (locale: string) => new Intl.DisplayNames([tag(locale).split('-')[0]], { type: 'language' }).of(tag(locale)) ?? locale;

type Translate = (id: string, args?: Record<string, string | number>) => string;

export function describe(t: Translate, longDuration: (seconds: number) => string) {
	const when = (decided: boolean, line: string) => (decided ? [t(line)] : []);
	const counted = (items: unknown[], line: string) => (items.length ? [t(line, { count: items.length })] : []);
	const ways = (listed: SignInWay[]) => new Intl.ListFormat(undefined, { type: 'disjunction' }).format(listed.map((way) => t(WAYS[way])));

	function screen({ 'screen-lock': lock }: Policy): string[] {
		const off = lock['screen-off'];
		const after = lock['lock-after'];
		return [
			...(lock.enabled == null ? [] : [t(lock.enabled ? 'organization-managed-lock-on' : 'organization-managed-lock-off')]),
			...(off == null ? [] : [off ? t('organization-managed-screen-off', { duration: longDuration(off) }) : t('organization-managed-screen-stays-on')]),
			...(after == null ? [] : [after ? t('organization-managed-lock-after', { duration: longDuration(after) }) : t('organization-managed-lock-at-once')])
		];
	}

	function updates({ updates }: Policy): string[] {
		return [
			...(updates.schedule ? [t(SCHEDULES[updates.schedule])] : []),
			...(updates.download == null ? [] : [t(updates.download ? 'organization-managed-download-on' : 'organization-managed-download-off')]),
			...(updates.channel ? [t(CHANNELS[updates.channel])] : [])
		];
	}

	function software({ software, developer, extensions, encryption }: Policy): string[] {
		const sources = software['app-sources'];
		const list = new Intl.ListFormat(undefined, { type: 'disjunction' });
		return [
			...when(!software['system-packages'], 'organization-managed-system-packages'),
			...when(!software['package-sources'], 'organization-managed-package-sources'),
			...(sources ? [sources.length ? t('organization-managed-app-sources', { sources: list.format(sources.map((source) => SOURCES[source])) }) : t('organization-managed-no-apps')] : []),
			...(developer.tools == null ? [] : [t(developer.tools ? 'organization-managed-developer-on' : 'organization-managed-developer-off')]),
			...when(!extensions.unreviewed, 'organization-managed-unreviewed-extensions'),
			...when(encryption['trusted-startup-required'], 'organization-managed-trusted-startup'),
			...when(encryption['recovery-key-required'] && !encryption['trusted-startup-required'], 'organization-managed-recovery-key'),
			...when(encryption.required && !encryption['recovery-key-required'] && !encryption['trusted-startup-required'], 'organization-managed-encryption')
		];
	}

	function access({ firewall, accounts, 'remote-login': remote, 'nearby-sharing': nearby, 'crash-reports': crashes }: Policy): string[] {
		return [
			...when(!firewall['home-networks'], 'organization-managed-home-networks'),
			...when(!firewall['public-access'], 'organization-managed-public-access'),
			...when(!firewall['open-ports'], 'organization-managed-open-ports'),
			...when(!accounts.add || !accounts.administrators, 'organization-managed-accounts'),
			...when(!accounts['automatic-sign-in'], 'organization-managed-automatic-sign-in'),
			...when(!remote.allowed, 'organization-managed-remote-login-off'),
			...when(remote.allowed && !remote.passwords, 'organization-managed-remote-login-keys'),
			...(nearby['visible-to'] ? [t(NEARBY[nearby['visible-to']])] : []),
			...(crashes.send ? [t(CRASH_REPORTS[crashes.send])] : [])
		];
	}

	function signIn({ 'sign-in': signIn }: Policy): string[] {
		const taken = signIn['taken-out'];
		return [
			...(signIn.ways ? [t('organization-managed-sign-in-ways', { ways: ways(signIn.ways) })] : []),
			...when(signIn['security-keys'] != null, 'organization-managed-security-keys'),
			...when(signIn['key-attestation'], 'organization-managed-key-attestation'),
			...when(signIn['card-issuers'] != null, 'organization-managed-card-issuers'),
			...(taken ? [t(TAKEN_OUT[taken])] : []),
			...(signIn.administrators ? [t('organization-managed-administrators', { ways: ways(signIn.administrators) })] : [])
		];
	}

	function devices({ usb, erase, devices, 'screen-capture': capture }: Policy): string[] {
		return [
			...(usb.protection ? [t(USB[usb.protection])] : []),
			...when(usb['read-only'], 'organization-managed-usb-read-only'),
			...(erase.allowed === 'everyone' || erase.allowed === 'no-one' ? [t(ERASE[erase.allowed])] : []),
			...when(!devices.camera, 'organization-managed-camera'),
			...when(!devices.microphone, 'organization-managed-microphone'),
			...when(!devices.bluetooth, 'organization-managed-bluetooth'),
			...when(!capture.screenshots, 'organization-managed-screenshots'),
			...when(!capture.recording, 'organization-managed-recording')
		];
	}

	function setup({ network, certificates, printers, appearance, region, settings, apps }: Policy): string[] {
		return [
			...counted([...network.wifi, ...network.profiles], 'organization-managed-networks'),
			...counted(certificates.authorities, 'organization-managed-certificates'),
			...counted(printers, 'organization-managed-printers'),
			...when(appearance.wallpaper != null, 'organization-managed-wallpaper'),
			...(region['time-zone'] ? [t('organization-managed-time-zone', { zone: region['time-zone'] })] : []),
			...(region.language ? [t('organization-managed-language', { language: languageName(region.language) })] : []),
			...counted(settings.hidden, 'organization-managed-hidden-settings'),
			...counted(apps.hidden, 'organization-managed-hidden-apps'),
			...counted(apps.blocked, 'organization-managed-blocked-apps'),
			...counted(apps.installed, 'organization-managed-installed-apps'),
			...when(!apps.downloaded, 'organization-managed-downloaded')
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
							? t('organization-managed-kiosk-site', { account: kiosk.account!, site: kiosk.site })
							: t('organization-managed-kiosk-app', { account: kiosk.account! }),
						...(after ? [t('organization-managed-kiosk-reset-after', { duration: longDuration(after) })] : []),
						...(at ? [t('organization-managed-kiosk-reset-at', { time: clock(at) })] : [])
					]
				: []),
			...counted(oneApp.accounts, 'organization-managed-one-app'),
			...(oneApp.accounts.length ? [t(oneApp['file-picker'] === 'off' ? 'organization-managed-one-app-files-off' : 'organization-managed-one-app-documents')] : [])
		];
	}

	/** Each setting the organization decided, in plain words. */
	return (policy: Policy): string[] => [
		...screen(policy),
		...updates(policy),
		...software(policy),
		...access(policy),
		...signIn(policy),
		...devices(policy),
		...setup(policy),
		...kiosk(policy)
	];
}
