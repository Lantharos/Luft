import * as meet from '#lib/bridge/meet.js';
import type { Installed } from '#lib/bindings.js';
import { session } from './meet.svelte.js';

class LuftState {
	installed = $state<Installed | null>(null);

	async open() {
		session.go('luft');
		this.installed = null;
		const found = await session.run(
			'luft',
			() => meet.luft().then((installed) => ({ installed })),
			() => this.open()
		);
		if (!found) return;
		if (found.installed) this.installed = found.installed;
		else session.go('hello', -1);
	}

	async giveWindows() {
		const installed = await session.run('give', () => meet.giveWindows(), () => this.giveWindows());
		if (installed) this.installed = installed;
	}

	async cleanUp() {
		const installed = await session.run(
			'remove',
			() => meet.undo().then(() => meet.luft()),
			() => this.cleanUp()
		);
		if (installed) this.installed = installed;
	}

	async start() {
		await session.run('restart', () => meet.startLuft(), () => this.start());
	}

	async remove() {
		await session.working('remove', 'removing', () => meet.removeLuft().then(() => true), () => this.remove(), 'removed', 'luft');
	}
}

export const luft = new LuftState();
