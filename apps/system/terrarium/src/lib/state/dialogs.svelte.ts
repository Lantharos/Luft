import type { Machine, Snapshot } from '#lib/bindings.js';

export type Dialog =
	| { kind: 'new' }
	| { kind: 'rename'; machine: Machine }
	| { kind: 'fork'; machine: Machine }
	| { kind: 'settings'; machine: Machine }
	| { kind: 'snapshots'; id: string }
	| { kind: 'turn-off'; machine: Machine }
	| { kind: 'delete'; machine: Machine }
	| { kind: 'restore'; machine: Machine; snapshot: Snapshot }
	| { kind: 'delete-snapshot'; machine: Machine; snapshot: Snapshot };

class Dialogs {
	current = $state.raw<Dialog | null>(null);

	open(dialog: Dialog) {
		this.current = dialog;
	}

	close = () => {
		this.current = null;
	};
}

export const dialogs = new Dialogs();
