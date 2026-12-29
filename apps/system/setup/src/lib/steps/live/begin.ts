import type { Target } from '#lib/bindings.js';
import { flow } from '#lib/state/flow.svelte.js';
import { install } from '#lib/state/install.svelte.js';

export async function begin(target: Target) {
	if (!(await install.install(target))) return;
	flow.restore(['account']);
	if (install.forSomeoneElse) flow.skip('account');
	flow.next();
}
