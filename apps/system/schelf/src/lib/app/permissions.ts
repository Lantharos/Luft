import type { Component } from 'svelte';
import AppWindow from '@luft/symbols/icons/app-window';
import Camera from '@luft/symbols/icons/camera';
import Folder from '@luft/symbols/icons/folder';
import FolderOpen from '@luft/symbols/icons/folder-open';
import Gamepad2 from '@luft/symbols/icons/gamepad-2';
import Globe from '@luft/symbols/icons/globe';
import HardDrive from '@luft/symbols/icons/hard-drive';
import KeyRound from '@luft/symbols/icons/key-round';
import MessagesSquare from '@luft/symbols/icons/messages-square';
import Mic from '@luft/symbols/icons/mic';
import MonitorUp from '@luft/symbols/icons/monitor-up';
import Printer from '@luft/symbols/icons/printer';
import ShieldCheck from '@luft/symbols/icons/shield-check';
import SquareTerminal from '@luft/symbols/icons/square-terminal';
import Usb from '@luft/symbols/icons/usb';
import Volume2 from '@luft/symbols/icons/volume-2';
import { i18n, t } from '@luft/i18n';
import type { Permissions } from '#lib/bindings.js';
import { permissionRows, type PermissionRow } from '../../../adler/permissions/rows';

const icons = {
	'app-window': AppWindow,
	camera: Camera,
	folder: Folder,
	'folder-open': FolderOpen,
	'gamepad-2': Gamepad2,
	globe: Globe,
	'hard-drive': HardDrive,
	'key-round': KeyRound,
	'messages-square': MessagesSquare,
	mic: Mic,
	'monitor-up': MonitorUp,
	printer: Printer,
	'shield-check': ShieldCheck,
	'square-terminal': SquareTerminal,
	usb: Usb,
	'volume-2': Volume2
} satisfies Record<PermissionRow['icon'], Component>;

export interface Access extends Omit<PermissionRow, 'icon'> {
	icon: Component;
}

export function describe(permissions: Permissions): Access[] {
	return permissionRows(permissions, t, i18n.formats).map((entry) => ({ ...entry, icon: icons[entry.icon] }));
}
