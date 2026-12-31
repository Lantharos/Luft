import type { Drive, LuftRoom, Volume } from './bindings';
import { isLuftStorage } from './partitions/types';

const ROOTS = ['/sysroot', '/'];

export function luftRoom(drive: Drive, offset: number): LuftRoom | null {
	return drive.luft.find((room) => room.offset === offset) ?? null;
}

function ownedByLuft(volume: Volume) {
	return volume.mountPoints.some((point) => ROOTS.includes(point)) || (volume.system && isLuftStorage(volume.partitionType));
}

export function luftSize(drive: Drive) {
	return drive.segments.reduce((size, segment) => (segment.kind === 'volume' && ownedByLuft(segment) ? size + segment.size : size), 0);
}
