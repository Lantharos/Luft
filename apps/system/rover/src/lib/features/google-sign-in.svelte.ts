import { activationToken } from '@luft/ui';
import { commands } from '#lib/bindings.js';
import type { SignInStep, Step } from '#lib/bindings.js';
import type { FileManager } from '#lib/file-manager/manager.svelte.js';

class GoogleSignIn {
	step = $state.raw<Step | null>(null);
	#session: string | null = null;
	#page: string | null = null;
	#manager: FileManager | null = null;
	#arriving: string | null = null;

	start = async (manager: FileManager) => {
		this.#manager = manager;
		this.#page = null;
		this.step = { step: 'working' };
		try {
			const session = await commands.cloudSignInToGoogle();
			this.#session = session;
			this.#show(await commands.cloudSignInStep({ session }));
		} catch (caught) {
			this.step = null;
			manager.notify(caught);
		}
	};

	receive = ({ session, step }: SignInStep) => {
		if (session === this.#session) this.#show(step);
	};

	openPage = async () => {
		if (this.#page) await commands.cloudOpenSignInPage({ url: this.#page, token: await activationToken() }).catch(this.#manager?.notify);
	};

	cancel = () => {
		this.#arriving = null;
		if (this.#session && this.step?.step !== 'done' && this.step?.step !== 'failed') void commands.cloudCancelSignIn({ session: this.#session });
		this.#session = null;
		this.step = null;
	};

	#show(step: Step) {
		this.step = step;
		if (step.step === 'browser' && this.#page !== step.url) {
			this.#page = step.url;
			void this.openPage();
		}
		if (step.step === 'done') void this.#arrive(step.account);
	}

	async #arrive(account: string) {
		this.#session = null;
		this.#arriving = account;
		this.step = { step: 'working' };
		await this.#manager!.cloud.load();
		await this.drivesChanged();
	}

	drivesChanged = async () => {
		const manager = this.#manager;
		const drive = manager?.cloud.drives.find((drive) => drive.account === this.#arriving);
		if (!manager || !drive || drive.state === 'connecting') return;
		this.#arriving = null;
		this.step = null;
		if (drive.state === 'ready') await manager.navigate(drive.path);
		else manager.notify(drive.problem ?? drive.state);
	};
}

export const googleSignIn = new GoogleSignIn();
