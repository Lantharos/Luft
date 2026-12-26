<script lang="ts">
	import { t } from '@luft/i18n';
	import { Avatar, longDateTime, relativeDay, tooltip } from '@luft/ui';
	import ImageOff from '@luft/symbols/icons/image-off';
	import Reply from '@luft/symbols/icons/reply';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { commands } from '#lib/bindings.js';
	import type { Address, ConversationMessage } from '#lib/bindings.js';
	import { composer } from '#lib/compose/composer.svelte.js';
	import { mail } from '#lib/mail/mail.svelte.js';
	import Attachments from './Attachments.svelte';
	import MailBody from './MailBody.svelte';
	import { names } from './names';
	import { reader } from './reader.svelte';

	interface Props {
		message: ConversationMessage;
		expanded: boolean;
	}

	let { message, expanded }: Props = $props();

	let rendered = $derived(reader.bodies.get(message.id) ?? null);
	let failure = $derived(reader.failures.get(message.id) ?? null);
	let name = $derived(message.senderName || message.sender);
	let quotes = $state(0);
	let showQuotes = $state(false);
	let images = $state(false);
	let remembered = $state(false);

	let own = $derived(new Set(mail.accounts.map((account) => account.email)));
	let recipients = $derived([...message.recipients.to, ...message.recipients.cc]);

	$effect(() => {
		const sender = message.sender;
		void commands.imagesAllowed({ email: sender }).then((allowed) => {
			remembered = allowed;
			images = allowed;
		});
	});

	function label(address: Address) {
		return own.has(address.address) ? t('mailman-reader-me') : address.name || address.address;
	}

	async function always() {
		images = true;
		remembered = true;
		await commands.allowImages({ address: message.sender, allowed: true });
	}
</script>

{#if expanded}
	<article class="message">
		<header class="flex items-start gap-3">
			<Avatar picture={null} name={name} size={36} />
			<div class="min-w-0 flex-1">
				<div class="flex items-baseline gap-2">
					<span class="truncate text-[14px] font-semibold">{name}</span>
					<span class="min-w-0 truncate text-[12.5px] text-[var(--text-muted)]" data-selectable>{message.sender}</span>
				</div>
				<p class="truncate text-[12.5px] text-[var(--text-muted)]" data-selectable>
					{recipients.length ? t('mailman-reader-to', { recipients: names(recipients.map(label)) }) : t('mailman-reader-undisclosed')}
				</p>
			</div>
			<span class="flex-none pt-0.5 text-[12.5px] text-[var(--text-muted)]" {@attach tooltip(longDateTime(message.date))}>{relativeDay(message.date)}</span>
			{#if message.draft}
				<button type="button" class="plain-button edit" onclick={() => void composer.reopen(message.id)}>{t('mailman-reader-continue')}</button>
			{:else}
				<button type="button" class="icon-button reply" aria-label={t('mailman-reader-reply')} onclick={() => void composer.reply(message, rendered, false)} {@attach tooltip(t('mailman-reader-reply-tooltip'))}>
					<Reply size={16} />
				</button>
			{/if}
		</header>
		{#if rendered && rendered.remote.length && !images}
			<div class="notice">
				<ImageOff size={15} class="flex-none" />
				<span class="min-w-0 flex-1 truncate">
					{rendered.trackers ? t('mailman-reader-pictures-hidden-trackers', { count: rendered.trackers }) : t('mailman-reader-pictures-hidden')}
				</span>
				<button type="button" class="plain-button small" onclick={() => (images = true)}>{t('mailman-reader-show')}</button>
				<button type="button" class="plain-button small" onclick={() => void always()}>{t('mailman-reader-always', { sender: name })}</button>
			</div>
		{:else if rendered?.trackers && !remembered}
			<p class="notice quiet">{t('mailman-reader-trackers-blocked', { count: rendered.trackers })}</p>
		{/if}
		<div class="body">
			{#if rendered}
				<MailBody {rendered} {images} bind:quotes expandQuotes={showQuotes} />
				{#if quotes}
					<button type="button" class="more" aria-label={showQuotes ? t('mailman-reader-hide-quoted') : t('mailman-reader-show-quoted')} onclick={() => (showQuotes = !showQuotes)} {@attach tooltip(showQuotes ? t('mailman-reader-hide-quoted') : t('mailman-reader-show-quoted'))}>
						<Ellipsis size={16} />
					</button>
				{/if}
				<Attachments source={{ id: message.id }} attachments={rendered.attachments} />
			{:else if failure}
				<p class="text-[13px] text-[var(--danger)]">{failure}</p>
			{:else}
				<div class="placeholder"></div>
			{/if}
		</div>
	</article>
{:else}
	<button type="button" class="collapsed" onclick={() => reader.toggle(message.id)}>
		<Avatar picture={null} name={name} size={28} />
		<span class={['flex-none text-[13.5px] font-semibold', { unseen: !message.seen }]}>{name}</span>
		<span class="min-w-0 flex-1 truncate text-left text-[13px] text-[var(--text-muted)]">{message.snippet}</span>
		<span class="flex-none text-[12.5px] text-[var(--text-muted)]">{relativeDay(message.date)}</span>
	</button>
{/if}

<style>
	.message {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 20px;
		border-radius: 20px;
		background: var(--raised);
	}

	.edit {
		margin-top: -6px;
		min-height: 30px;
		padding-inline: 12px;
		font-size: 12.5px;
	}

	.reply {
		margin-top: -4px;
		height: 30px;
		width: 30px;
	}

	.body {
		padding-left: 48px;
	}

	.notice {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: 48px;
		border-radius: 12px;
		background: var(--surface);
		padding: 4px 4px 4px 12px;
		font-size: 12.5px;
		color: var(--text-muted);
	}

	.notice.quiet {
		background: none;
		padding: 0;
	}

	.small {
		min-height: 28px;
		padding-inline: 10px;
		font-size: 12.5px;
	}

	.more {
		display: grid;
		height: 20px;
		width: 34px;
		place-items: center;
		margin-top: 6px;
		border-radius: var(--radius-pill);
		background: var(--surface-hover);
		color: var(--text-muted);
	}

	.more:hover {
		background: var(--control-hover);
		color: var(--text);
	}

	.placeholder {
		height: 64px;
		border-radius: 12px;
		background: var(--surface);
		animation: pulse 1.4s ease-in-out infinite;
	}

	@keyframes pulse {
		50% {
			opacity: 0.4;
		}
	}

	.collapsed {
		display: flex;
		height: 52px;
		width: 100%;
		align-items: center;
		gap: 12px;
		border-radius: 18px;
		padding-inline: 16px 20px;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.collapsed:hover {
		background: var(--surface);
	}

	.unseen {
		color: var(--accent);
	}
</style>
