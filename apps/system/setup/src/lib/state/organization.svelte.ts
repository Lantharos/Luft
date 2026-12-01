import { commands, events, type Joining } from '#lib/bindings.js';
import { WAIT_FOR_PERSON } from '#lib/bridge/system.js';
import { flow } from './flow.svelte.js';

class OrganizationState {
	joining = $state<Joining | null>(null);
	belongsTo = $state<string | null>(null);
	private declined = '';

	async start() {
		this.offer(await commands.organizationOnSticks().catch(() => null));
		return events.organizationSticksChanged((found) => this.offer(found));
	}

	async lookUp() {
		this.belongsTo = (await commands.organizationCurrent().catch(() => null))?.name ?? null;
	}

	private offer(found: Joining | null) {
		if (!found || found.text === this.declined || flow.reached('organization')) return;
		this.joining = found;
		flow.restore(['organization']);
	}

	async fromCode(code: string) {
		this.joining = await commands.organizationFromCode({ code }, WAIT_FOR_PERSON);
		flow.restore(['organization']);
	}

	decline() {
		this.declined = this.joining?.text ?? '';
		this.joining = null;
		flow.skip('organization');
	}
}

export const organization = new OrganizationState();
