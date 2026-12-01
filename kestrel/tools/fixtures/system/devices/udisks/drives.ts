const MiB = 1024 ** 2;
const GiB = 1024 ** 3;

import GLib from 'gi://GLib';

const KELVIN = 273.15;
export const PASSPHRASE = 'correct horse';
export const LINUX_DATA = '0fc63daf-8483-4772-8e79-3d69d8477de4';
export const BASIC_DATA = 'ebd0a0a2-b9e5-4433-87c0-68b6b72699c7';
const EFI = 'c12a7328-f81f-11d2-ba4b-00a0c93ec93b';
const BIOS_BOOT = '21686148-6449-6e6f-744e-656564454649';
const MICROSOFT_RESERVED = 'e3c9e316-0b5c-4db8-817d-f92df00215ae';
const WINDOWS_RECOVERY = 'de94bba4-06d1-4d40-a16a-bfd50179d6ac';
const LINUX_SWAP = '0657fd6d-a4ab-43c4-84e5-0933c84b4f4f';
const SPACE_FOLDER = GLib.build_filenamev([GLib.get_user_state_dir(), 'luft-home', 'Space']);
export const SYSTEM_FOLDER = GLib.build_filenamev([GLib.get_user_state_dir(), 'luft-home', 'System']);
export const SYSTEM_MOUNTS = ['etc', 'sysroot', 'var'].map(name => GLib.build_filenamev([SYSTEM_FOLDER, name]));

export function prepareSystemFolders() {
  SYSTEM_MOUNTS.forEach(folder => GLib.mkdir_with_parents(folder, 0o755));
  GLib.chmod(SYSTEM_MOUNTS[0], 0o000);
}

export interface Identity {
  IdType: string;
  IdLabel: string;
  IdUUID: string;
}

export interface Smart {
  SmartUpdated: number;
  SmartTemperature: number;
  SmartPowerOnSeconds?: number;
  SmartPowerOnHours?: number;
  SmartNumBadSectors?: number;
  SmartFailing?: boolean;
  SmartCriticalWarning?: string[];
  SmartSelftestStatus?: string;
  SmartSelftestPercentRemaining?: number;
}

interface DriveDetails {
  Model?: string;
  Size: number;
  Vendor?: string;
  Media?: string;
  Removable?: boolean;
  MediaRemovable?: boolean;
  Ejectable?: boolean;
  CanPowerOff?: boolean;
  ConnectionBus?: string;
  RotationRate?: number;
  SortKey?: string;
}

interface Filesystem extends Partial<Identity> {
  IdUsage?: string;
  IdVersion?: string;
  mounts?: string[];
  encrypted?: {passphrase: string; inner: Identity; mounted?: string[]};
}

const drive = (id: string, props: DriveDetails) => ({
  path: `/org/freedesktop/UDisks2/drives/${id}`,
  Vendor: '', Model: '', Revision: '1.0', Serial: `${id}-serial`, WWN: '', Id: id, Media: '', MediaCompatibility: [],
  MediaRemovable: false, MediaAvailable: true, Removable: false, Ejectable: false, CanPowerOff: false, ConnectionBus: '',
  RotationRate: 0, SortKey: `00coldplug/${id}`, Optical: false, ...props,
});

const partition = (name: string, number: number, offset: number, size: number, type: string, filesystem: Filesystem) =>
  ({name, number, offset, size, type, flags: 0, uuid: `${number}0000000-0000-4000-8000-${String(offset).padStart(12, '0')}`, ...filesystem});

export type DriveProperties = ReturnType<typeof drive>;

export interface FixtureDrive {
  drive: DriveProperties;
  ata?: Smart;
  nvme?: Smart;
  device: string;
  partitionPrefix: string;
  size: number;
  table: string;
  partitions: ReturnType<typeof partition>[];
}

export const pluggedInDrive = (): FixtureDrive => ({
  drive: drive('Kingston_DataTraveler', {Vendor: 'Kingston', Model: 'DataTraveler', Size: 64 * GiB, ConnectionBus: 'usb', Media: 'thumb',
    Removable: true, MediaRemovable: true, Ejectable: true, CanPowerOff: true, SortKey: '01hotplug/Kingston'}),
  device: 'sde', partitionPrefix: '', size: 64 * GiB, table: 'dos',
  partitions: [
    partition('', 1, MiB, 64 * GiB - 2 * MiB, '0x07', {IdUsage: 'filesystem', IdType: 'exfat', IdVersion: '1.0', IdLabel: 'PHOTOS', IdUUID: '3C9E-71B4'}),
  ],
});

/** A USB stick with an organization's enrollment file, already mounted on `folder`. */
export const organizationStick = (folder: string, uuid: string): FixtureDrive => ({
  drive: drive('Verbatim_Store', {Vendor: 'Verbatim', Model: 'Store n Go', Size: 8 * GiB, ConnectionBus: 'usb', Media: 'thumb',
    Removable: true, MediaRemovable: true, Ejectable: true, CanPowerOff: true, SortKey: '01hotplug/Verbatim'}),
  device: 'sdf', partitionPrefix: '', size: 8 * GiB, table: 'dos',
  partitions: [
    partition('', 1, MiB, 8 * GiB - 2 * MiB, '0x0c', {IdUsage: 'filesystem', IdType: 'vfat', IdVersion: 'FAT32', IdLabel: 'ACME', IdUUID: uuid,
      mounts: [folder]}),
  ],
});

export function fixtureDrives(user: string): FixtureDrive[] {
  return [
    {
      drive: drive('Samsung_SSD_990_PRO', {Model: 'Samsung SSD 990 PRO 1TB', Size: 1000 * GiB}),
      nvme: {SmartUpdated: 1, SmartCriticalWarning: [], SmartPowerOnHours: 2140, SmartTemperature: 311, SmartSelftestStatus: 'success'},
      device: 'nvme0n1', partitionPrefix: 'p', size: 1000 * GiB, table: 'gpt',
      partitions: [
        partition('', 1, MiB, 600 * MiB, EFI, {IdUsage: 'filesystem', IdType: 'vfat', IdVersion: 'FAT32', IdUUID: '7A21-0C3E', mounts: ['/boot/efi']}),
        partition('', 2, 601 * MiB, GiB, LINUX_DATA, {IdUsage: 'filesystem', IdType: 'ext4', IdVersion: '1.0', IdUUID: 'boot-uuid', mounts: ['/boot']}),
        partition('', 3, 1625 * MiB, 990 * GiB, LINUX_DATA, {IdUsage: 'filesystem', IdType: 'btrfs', IdLabel: 'fedora', IdUUID: 'root-uuid', mounts: ['/', '/home']}),
      ],
    },
    {
      drive: drive('WDC_WD20EZRZ', {Vendor: 'Western Digital', Model: 'WDC WD20EZRZ', Size: 2000 * GiB, RotationRate: 5400, ConnectionBus: ''}),
      ata: {SmartUpdated: 1, SmartPowerOnSeconds: 3 * 365 * 24 * 3600, SmartTemperature: 32 + KELVIN, SmartNumBadSectors: 0, SmartFailing: false},
      device: 'sda', partitionPrefix: '', size: 2000 * GiB, table: 'gpt',
      partitions: [
        partition('', 1, MiB, 1500 * GiB, LINUX_DATA, {IdUsage: 'crypto', IdType: 'crypto_LUKS', IdVersion: '2', IdUUID: 'archive-luks',
          encrypted: {passphrase: PASSPHRASE, inner: {IdType: 'ext4', IdLabel: 'Archive', IdUUID: 'archive-ext4'}}}),
      ],
    },
    {
      drive: drive('Crucial_P3', {Vendor: 'Crucial', Model: 'CT500P3SSD8', Size: 500 * GiB, SortKey: '00coldplug/zzz-Crucial'}),
      nvme: {SmartUpdated: 1, SmartCriticalWarning: [], SmartPowerOnHours: 9310, SmartTemperature: 309, SmartSelftestStatus: 'success'},
      device: 'nvme1n1', partitionPrefix: 'p', size: 500 * GiB, table: 'gpt',
      partitions: [
        partition('EFI system partition', 1, MiB, 100 * MiB, EFI, {IdUsage: 'filesystem', IdType: 'vfat', IdVersion: 'FAT32', IdLabel: 'SYSTEM', IdUUID: '5C1E-9A02'}),
        partition('Microsoft reserved partition', 2, 101 * MiB, 16 * MiB, MICROSOFT_RESERVED, {}),
        partition('Basic data partition', 3, 117 * MiB, 498 * GiB, BASIC_DATA, {IdUsage: 'filesystem', IdType: 'ntfs', IdLabel: 'Windows', IdUUID: '7E3A21C95B1F04D2'}),
        partition('', 4, 117 * MiB + 498 * GiB, 750 * MiB, WINDOWS_RECOVERY, {IdUsage: 'filesystem', IdType: 'ntfs', IdUUID: '12F4A0B39C7E5D61'}),
      ],
    },
    {
      drive: drive('SanDisk_Ultra', {Vendor: 'SanDisk', Model: 'Ultra', Size: 32 * GiB, ConnectionBus: 'usb', Media: 'thumb',
        Removable: true, MediaRemovable: true, Ejectable: true, CanPowerOff: true, SortKey: '01hotplug/SanDisk'}),
      device: 'sdb', partitionPrefix: '', size: 32 * GiB, table: 'dos',
      partitions: [
        partition('', 1, MiB, 32 * GiB - 2 * MiB, '0x07', {IdUsage: 'filesystem', IdType: 'exfat', IdVersion: '1.0', IdLabel: 'TRAVEL', IdUUID: '64A1-22F0',
          mounts: [`/run/media/${user}/TRAVEL`]}),
      ],
    },
    {
      drive: drive('Seagate_Barracuda', {Vendor: 'Seagate', Model: 'ST1000DM010', Size: 1000 * GiB, RotationRate: 7200}),
      ata: {SmartUpdated: 1, SmartPowerOnSeconds: 7 * 365 * 24 * 3600, SmartTemperature: 41 + KELVIN, SmartNumBadSectors: 24, SmartFailing: true},
      device: 'sdc', partitionPrefix: '', size: 1000 * GiB, table: 'gpt',
      partitions: [
        partition('', 1, MiB, 400 * GiB, BASIC_DATA, {IdUsage: 'filesystem', IdType: 'ntfs', IdLabel: 'Old Windows', IdUUID: '0AB2C3D4E5F60718'}),
      ],
    },
    {
      drive: drive('Kingston_A400', {Vendor: 'Kingston', Model: 'A400', Size: 8 * GiB, SortKey: '00coldplug/zz-Kingston'}),
      device: 'sdd', partitionPrefix: '', size: 8 * GiB, table: 'gpt',
      partitions: [
        partition('', 1, MiB, MiB, BIOS_BOOT, {}),
        partition('Microsoft reserved partition', 2, 2 * MiB, 16 * MiB, MICROSOFT_RESERVED, {}),
        partition('', 3, 18 * MiB, 512 * MiB, LINUX_SWAP, {IdUsage: 'other', IdType: 'swap', IdVersion: '1', IdUUID: 'lab-swap'}),
        partition('', 4, 530 * MiB, 2 * GiB, LINUX_DATA, {IdUsage: 'filesystem', IdType: 'ext4', IdLabel: 'Projects', IdUUID: 'lab-projects', mounts: [SPACE_FOLDER]}),
        partition('', 5, 2578 * MiB, GiB, LINUX_DATA, {IdUsage: 'filesystem', IdType: 'ext4', IdLabel: 'Scratch', IdUUID: 'lab-scratch', mounts: []}),
        partition('', 6, 3602 * MiB, 256 * MiB, LINUX_DATA, {}),
      ],
    },
    {
      drive: drive('Micron_7450', {Vendor: 'Micron', Model: '7450 PRO', Size: 1000 * GiB, SortKey: '00coldplug/zzzz-Micron'}),
      nvme: {SmartUpdated: 1, SmartCriticalWarning: [], SmartPowerOnHours: 480, SmartTemperature: 308, SmartSelftestStatus: 'success'},
      device: 'nvme2n1', partitionPrefix: 'p', size: 1000 * GiB, table: 'gpt',
      partitions: [
        partition('', 1, MiB, 999 * GiB, LINUX_DATA, {IdUsage: 'crypto', IdType: 'crypto_LUKS', IdVersion: '2', IdUUID: 'system-luks',
          encrypted: {passphrase: PASSPHRASE, inner: {IdType: 'btrfs', IdLabel: 'luft', IdUUID: 'system-btrfs'}, mounted: SYSTEM_MOUNTS}}),
      ],
    },
  ];
}
