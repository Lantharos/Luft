import { appWindow } from '@lantharos/sabine';
import { i18n } from '@luft/i18n';
import { appearance, keepWindowState, Toasts } from '@luft/ui';
import { SvelteMap } from 'svelte/reactivity';
import { commands, events, type Host, type Machine } from '#lib/bindings.js';

const NOTICE_MS = 6000;

export const isAgents = (machine: Machine) => machine.origin.kind === 'agent';

class Machines {
	list = $state.raw<Machine[]>([]);
	selectedId = $state<string | null>(null);
	host = $state.raw<Host>({ memoryMb: 8192, processors: 4, images: [], graphics: false });
	loaded = $state(false);
	visible = $state(true);
	readonly pictures = new SvelteMap<string, string>();
	readonly notices = new Toasts(NOTICE_MS);
	#pictures = false;

	yours = $derived(this.list.filter((machine) => !isAgents(machine)));
	agents = $derived(this.list.filter(isAgents));
	ordered = $derived([...this.yours, ...this.agents]);
	selected = $derived(this.list.find((machine) => machine.id === this.selectedId) ?? this.ordered[0] ?? null);

	/** Loads the machines and follows them; `pictures` keeps their screens' pictures current while the window can be seen. */
	async start({ pictures = true } = {}) {
		const [state, list, restored] = await Promise.all([commands.appState(), commands.machines(), appWindow.restoredState<string>()]);
		appearance.start(state);
		await i18n.ready;
		events.machinesChanged((machine) => this.#changed(machine));
		events.machinesRemoved((id) => this.#removed(id));
		this.#pictures = pictures;
		if (pictures) events.machinesThumbnail((id) => void this.#picture(id));
		this.list = list.sort((a, b) => a.created - b.created);
		this.selectedId = restored ?? null;
		keepWindowState(() => this.selected?.id ?? null);
		this.loaded = true;
		void commands.host().then((host) => (this.host = host));
		this.#followVisibility(pictures);
	}

	select(id: string) {
		this.selectedId = id;
	}

	/** Runs a command on the service, showing what went wrong as a notice. */
	async run(task: () => Promise<unknown>) {
		try {
			await task();
			return true;
		} catch (reason) {
			this.notices.fail(reason);
			return false;
		}
	}

	#changed(machine: Machine) {
		const index = this.list.findIndex((known) => known.id === machine.id);
		this.list = index < 0 ? [...this.list, machine] : this.list.with(index, machine);
		if (index < 0 && this.#pictures) void this.#picture(machine.id);
	}

	#removed(id: string) {
		this.list = this.list.filter((machine) => machine.id !== id);
		this.pictures.delete(id);
	}

	async #picture(id: string) {
		const picture = await commands.thumbnail({ id }).catch(() => null);
		if (picture) this.pictures.set(id, picture);
	}

	#followVisibility(pictures: boolean) {
		const follow = (visible: boolean) => {
			this.visible = visible;
			if (!pictures) return;
			void commands.watch({ watching: visible });
			if (visible) for (const machine of this.list) void this.#picture(machine.id);
		};
		follow(appWindow.visible);
		appWindow.onVisibilityChanged(({ visible }) => follow(visible));
	}
}

export const machines = new Machines();
