import { SvelteSet } from 'svelte/reactivity';

type Message = { machine: string; open: boolean } | { ask: true };

const channel = new BroadcastChannel('terrarium-popouts');

function hear(handle: (message: Message) => void) {
	const listener = ({ data }: MessageEvent<Message>) => handle(data);
	channel.addEventListener('message', listener);
	return () => channel.removeEventListener('message', listener);
}

class Popouts {
	readonly open = new SvelteSet<string>();

	watch() {
		const stop = hear((message) => {
			if ('ask' in message) return;
			if (message.open) this.open.add(message.machine);
			else this.open.delete(message.machine);
		});
		channel.postMessage({ ask: true } satisfies Message);
		return stop;
	}

	host(machine: string) {
		const tell = (open: boolean) => channel.postMessage({ machine, open } satisfies Message);
		const stop = hear((message) => {
			if ('ask' in message) tell(true);
		});
		const leave = () => tell(false);
		addEventListener('pagehide', leave);
		tell(true);
		return () => {
			stop();
			removeEventListener('pagehide', leave);
			leave();
		};
	}
}

export const popouts = new Popouts();
