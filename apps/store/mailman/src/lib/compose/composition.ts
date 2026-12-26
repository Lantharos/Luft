import { t } from '@luft/i18n';
import { longDateTime } from '@luft/ui';
import type { Attached, Composition as Kept, ConversationMessage, Draft, Rendered, Reopened } from '#lib/bindings.js';
import { mail } from '#lib/mail/mail.svelte.js';
import { quotedText } from './editor/text';
import { escapeHtml } from './html';
import { ownIdentity } from './identity';

export interface Composition extends Kept {
	key: number;
}

export interface Content {
	source: string;
	html: string;
	text: string;
	inline: Attached[];
	empty: boolean;
}

const paragraph = (text: string) => `<p>${escapeHtml(text).replace(/\n/g, '<br>') || '<br>'}</p>`;

function prefixed(subject: string, prefix: 'Re' | 'Fwd') {
	return new RegExp(`^${prefix}:`, 'i').test(subject) ? subject : `${prefix}: ${subject}`;
}

function quoted(rendered: Rendered) {
	return rendered.plain ? `<div style="white-space:pre-wrap">${escapeHtml(rendered.text)}</div>` : rendered.html;
}

export function replyTo(message: ConversationMessage, rendered: Rendered | null, all: boolean): Partial<Kept> {
	const isOwn = (address: string) => mail.accounts.some((account) => account.email === address) || ownIdentity(address, mail.identities) !== null;
	const recipients = message.recipients;
	const from = { name: message.senderName, address: message.sender };
	const sentByMe = isOwn(message.sender);
	const to = sentByMe ? recipients.to : recipients.replyTo?.length ? recipients.replyTo : [from];
	const cc = all ? [...(sentByMe ? [] : recipients.to), ...recipients.cc].filter((address) => !isOwn(address.address) && !to.some((existing) => existing.address === address.address)) : [];
	const header = t('mailman-compose-quote-header', { date: longDateTime(message.date), name: message.senderName || message.sender });
	const body = rendered ? quoted(rendered) : escapeHtml(message.snippet);
	return {
		to,
		cc,
		showCopies: cc.length > 0,
		subject: prefixed(message.subject, 'Re'),
		quote: `<div>${escapeHtml(header)}</div><blockquote type="cite" style="margin:0 0 0 .8ex;border-left:2px solid #ccc;padding-left:1ex">${body}</blockquote>`,
		inReplyTo: message.messageId,
		references: [...message.references.split(/\s+/).filter(Boolean), ...(message.messageId ? [message.messageId] : [])]
	};
}

export function forwarded(message: ConversationMessage, rendered: Rendered): Partial<Kept> {
	const header = [
		t('mailman-compose-forwarded'),
		t('mailman-compose-forwarded-from', { sender: `${message.senderName} <${message.sender}>` }),
		t('mailman-compose-forwarded-date', { date: longDateTime(message.date) }),
		t('mailman-compose-forwarded-subject', { subject: message.subject })
	]
		.map(escapeHtml)
		.join('<br>');
	return { subject: prefixed(message.subject, 'Fwd'), quote: `<div>${header}</div><br>${quoted(rendered)}` };
}

export function reopened({ from: _, html, ...written }: Reopened): Partial<Kept> {
	return { ...written, showCopies: written.cc.length + written.bcc.length > 0, body: html };
}

export function written(text: string, signature: string) {
	return `${paragraph(text)}${signature}`;
}

export function draftOf(composition: Composition, content: Content, sendAt: number | null): Draft {
	const { account, identity, from, to, cc, bcc, subject, quote, inReplyTo, references, remindAfter } = composition;
	return {
		account,
		identity,
		from,
		to,
		cc,
		bcc,
		subject,
		html: content.html,
		quote,
		text: [content.text, quote && quotedText(quote)].filter(Boolean).join('\n\n'),
		attachments: [...composition.attachments.map(({ path, name }) => ({ path, name, cid: null })), ...content.inline],
		inReplyTo,
		references,
		sendAt,
		remindAfter
	};
}

export function isBlank(composition: Composition, content: Content) {
	const { to, cc, bcc, subject, attachments, replaces } = composition;
	return replaces === null && content.empty && !subject.trim() && !to.length && !cc.length && !bcc.length && !attachments.length;
}
