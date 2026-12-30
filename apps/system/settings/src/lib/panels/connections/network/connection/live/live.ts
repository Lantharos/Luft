import type { Details, Link, Network, Radio } from '@luft/network';
import { commands } from '#lib/bindings.js';
import type { Target } from '../../../../../../../adler/connections/network/mac';

export interface Live {
	state: Link;
	details: Details | null;
	strength?: number;
	radio?: Radio | null;
	speed?: number | null;
	exposed?: { editable: boolean };
	connect: () => Promise<unknown>;
	disconnect: () => Promise<unknown>;
}

export function describeLive(target: Target, network: Network): Live | null {
	if (target.kind === 'wifi') {
		const wifi = network.wifi;
		const found = wifi?.networks.find((candidate) => candidate.ssid === target.ssid);
		if (!wifi || !found) return null;
		return {
			state: found.state,
			details: found.details,
			strength: found.strength,
			radio: found.radio,
			speed: found.radio?.bitrate || null,
			connect: () => commands.networkActivate({ connection: target.path, device: wifi.device }),
			disconnect: () => commands.networkDisconnect({ device: wifi.device })
		};
	}
	if (target.kind === 'wired') {
		const wired = network.wired.find((candidate) => candidate.device === target.device);
		if (!wired) return null;
		return {
			state: wired.state,
			details: wired.details,
			speed: wired.speed,
			connect: () => commands.networkActivate({ connection: target.path, device: wired.device }),
			disconnect: () => commands.networkDisconnect({ device: wired.device })
		};
	}
	const vpn = network.vpns.find((candidate) => candidate.connection === target.path);
	if (!vpn) return null;
	return {
		state: vpn.state,
		details: null,
		exposed: vpn.withoutPresharedKey ? { editable: !vpn.managed } : undefined,
		connect: () => commands.networkActivate({ connection: vpn.connection }),
		disconnect: () => commands.networkDeactivate({ active: vpn.active! })
	};
}
