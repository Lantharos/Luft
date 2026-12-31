import { i18n, t } from '@luft/i18n';
import { bytes } from '@luft/ui';
import type { Drive, WindowsVolume } from '#lib/bindings.js';

const GIB = 1024 ** 3;

const WINDOWS_BLOCKS = {
	bitlocker: 'setup-windows-bitlocker',
	hibernated: 'setup-windows-hibernated',
	dirty: 'setup-windows-dirty'
} as const;

export function windowsName(windows: WindowsVolume) {
	return windows.version ?? 'Windows';
}

export function whyWindowsCantShrink(windows: WindowsVolume, needed: number): string {
	if (!windows.blocked) return '';
	if (windows.blocked === 'full') return t('setup-windows-full', { size: bytes(Math.max(needed - windows.room, GIB)) });
	return t(WINDOWS_BLOCKS[windows.blocked]);
}

export function describeDrive(drive: Drive) {
	const systems = drive.windows ? [windowsName(drive.windows), ...drive.linux] : drive.linux;
	if (systems.length > 0) return t('setup-drive-has-systems', { systems: new Intl.ListFormat(i18n.locale).format(systems) });
	if (drive.partitions === 0) return t('setup-drive-empty');
	return t('setup-drive-partitions', { count: drive.partitions });
}
