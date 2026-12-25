import { appWindow } from '@lantharos/sabine';
import { saving } from '#lib/bridge/saving.svelte.js';
import { library } from '#lib/library/library.svelte.js';

class Closing {
	asking = $state(false);

	async close() {
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		await library.settle();
		await saving.retry();
		if (saving.failure === null) return this.leave();
		this.asking = true;
		if (!document.hasFocus()) void appWindow.requestAttention();
	}

	leave = async () => appWindow.close();
}

export const closing = new Closing();
