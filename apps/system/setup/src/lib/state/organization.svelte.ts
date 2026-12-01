import { commands, events, type Joining, type Stick } from '#lib/bindings.js';
import { WAIT_FOR_PERSON } from '#lib/bridge/system.js';
import { flow } from './flow.svelte.js';

class OrganizationState {
	joining = $state<Joining | null>(null);
	unusable = $state<string | null>(null);
	belongsTo = $state<string | null>(null);

	async start() {
		this.offer(await commands.organizationOnSticks().catch(() => null));
		return events.organizationSticksChanged((found) => this.offer(found));
	}

	async lookUp() {
		this.belongsTo = (await commands.organizationCurrent().catch(() => null))?.name ?? null;
	}

	private offer(found: Stick | null) {
		if (!found || flow.reached('organization')) return;
		this.joining = found.kind === 'valid' ? found : null;
		this.unusable = found.kind === 'invalid' ? found.problem : null;
		flow.restore(['organization']);
	}

	async fromCode(code: string) {
		this.joining = await commands.organizationFromCode({ code }, WAIT_FOR_PERSON);
		this.unusable = null;
		flow.restore(['organization']);
	}
}

export const organization = new OrganizationState();
