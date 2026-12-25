import { tick } from 'svelte';
import { t } from '@luft/i18n';
import { commands } from '#lib/bindings.js';
import type { Composition as Kept, ConversationMessage, Rendered, Reopened } from '#lib/bindings.js';
import * as api from '#lib/bridge/index.js';
import { list } from '#lib/mail/list.svelte.js';
import { mail } from '#lib/mail/mail.svelte.js';
import { reader } from '#lib/reader/reader.svelte.js';
import { toasts } from '#lib/shell/toasts.svelte.js';
import { Autosave } from './autosave';
import { draftOf, forwarded, isBlank, reopened, replyTo, written, type Composition } from './composition';
import type Editor from './editor/Editor.svelte';
import { signatureHtml } from './html';
import { isWildcard, ownIdentity, sendingFor, type Sending } from './identity';
import { parseMailto } from './mailto';
import { Progress } from './progress';

class Composer {
	current = $state<Composition | null>(null);
	expanded = $state(false);
	sending = $state(false);
	editor = $state.raw<Editor>();
	private keys = 0;
	private changed = false;
	private turn: Promise<void> = Promise.resolve();
	private sent = new Map<number, Kept>();
	private autosave = new Autosave(() => this.snapshot());
	private progress = new Progress({
		takeBack: (id) => void this.takeBack(id),
		reopen: (draft) => void this.reopen(draft),
		settled: (id) => this.sent.delete(id)
	});
	receive = this.progress.receive;

	defaultAccount() {
		const mailbox = mail.mailboxes.find((candidate) => `mailbox:${candidate.id}` === list.view);
		return mailbox?.account ?? list.current?.account ?? mail.accounts[0]?.id ?? 0;
	}

	signature(identity: number) {
		const signature = mail.identities.find((candidate) => candidate.id === identity)?.signature ?? '';
		return signature.trim() ? signatureHtml(signature) : '';
	}

	start(partial: Partial<Kept> = {}) {
		return this.replace(async () => partial);
	}

	reply(message: ConversationMessage, rendered: Rendered | null, all: boolean) {
		return this.start({ ...this.answeringFrom(message), ...replyTo(message, rendered, all) });
	}

	forward(message: ConversationMessage) {
		return this.replace(async () => {
			const rendered = await reader.body(message.id);
			if (!rendered) throw new Error(reader.failures.get(message.id));
			const indexes = rendered.attachments.filter((attachment) => !attachment.inline).map((attachment) => attachment.index);
			const attachments = indexes.length ? await commands.copyAttachments({ id: message.id, indexes }, api.LONG) : [];
			return { ...this.answeringFrom(message), ...forwarded(message, rendered), attachments };
		});
	}

	mailto(url: string) {
		const { body, ...parsed } = parseMailto(url);
		const { identity } = this.sendingFrom(this.defaultAccount(), null);
		return this.start({ ...parsed, showCopies: parsed.cc.length + parsed.bcc.length > 0, body: written(body, this.signature(identity)) });
	}

	reopen(id: number) {
		return this.replace(async () => {
			if (this.current?.replaces === id) return null;
			if (!(await reader.body(id))) throw new Error(reader.failures.get(id));
			return { ...this.fromReopened(await commands.reopenDraft({ id }, api.LONG)), replaces: id };
		});
	}

	/** Puts back the mail that was being written when Mailman last ended. */
	restore() {
		return this.inTurn(async () => {
			const kept = await commands.unfinished();
			if (!kept || !mail.accounts.length) return;
			const lost = mail.account(kept.account) ? {} : this.sendingFrom(this.defaultAccount(), null);
			this.open({ ...kept, ...lost }, true);
		});
	}

	/** Notes that the open mail isn't what it was when it was opened. */
	touch() {
		this.changed = true;
		this.autosave.touch();
	}

	async send(sendAt: number | null = null) {
		const composition = this.current;
		if (!composition || this.sending) return;
		this.sending = true;
		await this.inTurn(async () => {
			if (this.current !== composition) return;
			const before = this.snapshot();
			const queued = await this.handOver(() => commands.send({ draft: draftOf(composition, this.editor!.content(), sendAt), replaces: composition.replaces }));
			this.open(null);
			this.sent.set(queued.id, { ...before, replaces: null });
			if (sendAt === null) this.progress.sending(queued.id);
			else this.progress.scheduled(queued.id);
		});
		this.sending = false;
	}

	/** Puts the open mail away, in Drafts if anything was written. */
	close() {
		return this.replace(async () => null, true);
	}

	/** Lets the window go. A mail that can't be saved in Drafts is kept for the next time it opens. */
	async leave(end: () => unknown) {
		await this.close();
		await this.autosave.release();
		await end();
	}

	discard() {
		return this.inTurn(async () => {
			const replaces = this.current?.replaces ?? null;
			if (this.changed) await this.handOver(() => commands.keepUnfinished({ composition: null }));
			this.open(null);
			if (replaces !== null) await commands.act({ action: 'deleteForever', ids: [replaces] });
		});
	}

	private takeBack(id: number) {
		return this.inTurn(async () => {
			const saved = await this.save();
			const cancelled = await commands.cancelSend({ id }, api.LONG);
			if (cancelled) {
				this.progress.forget(id);
				this.open({ ...(this.sent.get(id) ?? this.fromReopened(cancelled)) }, true);
				this.sent.delete(id);
			} else if (this.current && saved !== null) {
				this.current.replaces = saved;
				await this.autosave.release();
			}
			if (saved !== null && !this.progress.showing) toasts.show(t('mailman-compose-saved'));
			this.progress.show();
		});
	}

	/** Opens another mail once the one that's open is safe. The next one is asked for first, so nothing closes for a mail that can't be opened. */
	private replace(next: () => Promise<Partial<Kept> | null>, closing = false) {
		return this.inTurn(async () => {
			const partial = await next();
			if (!partial && !closing) return;
			if (partial && !mail.accounts.length) return toasts.show(t('mailman-compose-no-account'));
			const saved = await this.save();
			this.open(partial);
			if (saved !== null && !this.progress.showing) toasts.show(t('mailman-compose-saved'));
		});
	}

	/** Files the open mail in Drafts and says which draft it became, if there was anything to save. */
	private async save() {
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		await tick();
		const composition = this.current;
		if (!composition || !this.changed) return null;
		const content = this.editor!.content();
		if (isBlank(composition, content)) {
			await this.handOver(() => commands.keepUnfinished({ composition: null }));
			return null;
		}
		return this.handOver(() => commands.saveDraft({ draft: draftOf(composition, content, null), replaces: composition.replaces }));
	}

	private async handOver<T>(work: () => Promise<T>) {
		await this.autosave.hold();
		try {
			return await work();
		} catch (error) {
			void this.autosave.release();
			throw error;
		}
	}

	private open(partial: Partial<Kept> | null, changed = false) {
		this.autosave.reset();
		this.changed = false;
		if (!partial) {
			this.current = null;
			this.expanded = false;
			return;
		}
		const sending = { ...this.sendingFrom(partial.account ?? this.defaultAccount(), null), ...partial };
		this.current = {
			key: ++this.keys,
			to: [],
			cc: [],
			bcc: [],
			showCopies: false,
			subject: '',
			body: written('', this.signature(sending.identity)),
			quote: '',
			attachments: [],
			inReplyTo: null,
			references: [],
			replaces: null,
			remindAfter: null,
			...sending
		};
		if (changed) void tick().then(() => this.touch());
	}

	private snapshot(): Kept {
		const { key: _, ...composition } = $state.snapshot(this.current!);
		return { ...composition, body: this.editor!.source() };
	}

	private sendingFrom(account: number, sending: Sending | null): Pick<Kept, 'account' | 'identity' | 'from'> {
		if (sending) return { account: sending.identity.account, identity: sending.identity.id, from: sending.from };
		const preferred = mail.preferredIdentity(account);
		return { account, identity: preferred?.id ?? 0, from: preferred && isWildcard(preferred) ? '' : null };
	}

	private answeringFrom(message: ConversationMessage) {
		return this.sendingFrom(mail.account(message.account) ? message.account : this.defaultAccount(), sendingFor(message, mail.identities));
	}

	private fromReopened(draft: Reopened): Partial<Kept> {
		const from = draft.from.toLowerCase();
		const own = ownIdentity(from, mail.identitiesOf(draft.account));
		const fallback = mail.preferredIdentity(draft.account);
		return { ...reopened(draft), ...this.sendingFrom(draft.account, own ?? (fallback ? { identity: fallback, from } : null)) };
	}

	/** One thing at a time, so two of them never fight over the open mail. */
	private inTurn(work: () => Promise<unknown>) {
		this.turn = this.turn.then(work).then(() => {}, toasts.fail);
		return this.turn;
	}
}

export const composer = new Composer();
