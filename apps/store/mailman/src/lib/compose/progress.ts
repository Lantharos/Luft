import { t } from '@luft/i18n';
import type { ToastAction } from '@luft/ui';
import type { OutboxEvent } from '#lib/bindings.js';
import { toasts } from '#lib/shell/toasts.svelte.js';

interface Handlers {
	takeBack: (id: number) => void;
	reopen: (draft: number) => void;
	settled: (id: number) => void;
}

/** Shows how the mail on its way out is doing. */
export class Progress {
	private inFlight = new Map<number, { started: boolean }>();
	private failed = new Set<number>();
	private failure: { id: number; toast: number } | null = null;

	constructor(private readonly handlers: Handlers) {}

	get showing() {
		return this.inFlight.size > 0 || this.failureShowing;
	}

	private get failureShowing() {
		return this.failure !== null && this.failure.toast === toasts.current?.id;
	}

	sending(id: number) {
		this.inFlight.set(id, { started: false });
		this.show();
	}

	scheduled(id: number) {
		toasts.show(t('mailman-compose-scheduled'), { action: this.undo(id) });
	}

	forget(id: number) {
		this.inFlight.delete(id);
		this.failed.delete(id);
	}

	receive = (event: OutboxEvent) => {
		const showingFailure = this.failureShowing && this.failure!.id === event.id;
		if (event.state === 'sending') {
			if (!showingFailure && !this.inFlight.has(event.id)) return;
			if (showingFailure) this.failure = null;
			this.inFlight.set(event.id, { started: true });
			return this.show();
		}
		const watched = this.inFlight.delete(event.id);
		if (event.state === 'failed') {
			if (!watched && this.failed.has(event.id)) return;
			this.failed.add(event.id);
			return this.fail(event.id, t(event.offline ? 'mailman-compose-offline' : 'mailman-compose-retrying'), event.reason, () => this.handlers.takeBack(event.id));
		}
		this.handlers.settled(event.id);
		this.failed.delete(event.id);
		if (event.state === 'refused') return this.fail(event.id, t('mailman-compose-refused'), event.reason, () => this.handlers.reopen(event.draft));
		if (this.inFlight.size) return this.show();
		if (!this.failureShowing) toasts.show(t('mailman-compose-sent'));
	};

	show() {
		const sending = [...this.inFlight];
		if (!sending.length || this.failureShowing) return;
		const [id, latest] = sending[sending.length - 1];
		toasts.show(sending.length === 1 ? t('mailman-compose-sending') : t('mailman-compose-sending-many', { count: sending.length }), {
			busy: true,
			duration: null,
			action: latest.started ? null : this.undo(id)
		});
	}

	private undo(id: number): ToastAction {
		return { label: t('mailman-compose-undo'), run: () => this.handlers.takeBack(id) };
	}

	private fail(id: number, message: string, reason: string, open: () => void) {
		toasts.show(message, {
			failed: true,
			duration: null,
			action: { label: t('mailman-compose-open-draft'), run: open },
			detail: { title: t('mailman-compose-why'), text: reason }
		});
		this.failure = { id, toast: toasts.current!.id };
	}
}
