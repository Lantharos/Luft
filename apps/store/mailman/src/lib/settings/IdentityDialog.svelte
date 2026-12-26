<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, Switch, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Identity } from '#lib/bindings.js';
	import { signatureHtml } from '#lib/compose/html.js';
	import { mail } from '#lib/mail/mail.svelte.js';
	import { toasts } from '#lib/shell/toasts.svelte.js';

	interface Props {
		identity: Identity;
		onclose: () => void;
	}

	let { identity, onclose }: Props = $props();

	const ADDRESS = /^(\*|[^\s@<>]+)@[^\s@<>]+\.[^\s@<>]+$/;

	let name = $derived(identity.name);
	let address = $derived(identity.address);
	let replyTo = $derived(identity.replyTo);
	let signature = $derived(identity.signature);
	let preferred = $derived(identity.preferred);
	let saving = $state(false);

	let fixed = $derived(identity.remote !== null);
	let valid = $derived(ADDRESS.test(address.trim()) && (!replyTo.trim() || ADDRESS.test(replyTo.trim())));
	let preview = $derived(signature.trim() ? signatureHtml(signature) : '');
	let removable = $derived(identity.id !== 0 && !identity.preferred);

	async function save() {
		if (!valid || saving) return;
		saving = true;
		try {
			await commands.saveIdentity({ identity: { ...identity, name: name.trim(), address: address.trim().toLowerCase(), replyTo: replyTo.trim(), signature, preferred } });
			await mail.reloadIdentities();
			onclose();
		} catch (error) {
			toasts.fail(error);
		} finally {
			saving = false;
		}
	}

	async function remove() {
		await commands.removeIdentity({ id: identity.id }).catch(toasts.fail);
		await mail.reloadIdentities();
		onclose();
	}
</script>

<Dialog title={identity.id === 0 ? t('mailman-identity-add-title') : identity.address} {onclose}>
	<div class="flex flex-col gap-3">
		<div class="grid grid-cols-2 gap-3">
			<TextField bind:value={name} label={t('mailman-identity-name')} showLabel />
			<TextField bind:value={address} label={t('mailman-identity-address')} showLabel disabled={fixed} placeholder={t('mailman-add-email-placeholder')} invalid={!!address.trim() && !ADDRESS.test(address.trim())} />
		</div>
		<TextField bind:value={replyTo} label={t('mailman-identity-reply-to')} showLabel placeholder={t('mailman-identity-reply-to-placeholder')} invalid={!!replyTo.trim() && !ADDRESS.test(replyTo.trim())} />
		<label class="flex flex-col gap-1.5">
			<span class="px-1 text-[13px] text-[var(--text-soft)]">{t('mailman-identity-signature')}</span>
			<textarea bind:value={signature} rows="3" class="signature-field" placeholder={t('mailman-identity-signature-placeholder')}></textarea>
		</label>
		{#if preview}
			<div class="preview" aria-label={t('mailman-identity-preview')}>
				<p>{t('mailman-identity-your-message')}</p>
				<div class="signature">{@html preview}</div>
			</div>
		{/if}
		{#if !identity.preferred}
			<div class="flex items-center justify-between gap-3 px-1">
				<span class="text-[14px]">{t('mailman-identity-make-default')}</span>
				<Switch checked={preferred} label={t('mailman-identity-make-default')} onchange={(on) => (preferred = on)} />
			</div>
		{/if}
	</div>
	{#snippet actions()}
		{#if removable}
			<button type="button" class="button danger mr-auto" onclick={() => void remove()}>{t('mailman-identity-remove')}</button>
		{/if}
		<button type="button" class="button" onclick={onclose}>{t('mailman-identity-cancel')}</button>
		<button type="button" class="button primary" disabled={!valid || saving} onclick={() => void save()}>{t('mailman-identity-save')}</button>
	{/snippet}
</Dialog>

<style>
	.signature-field {
		resize: none;
		border-radius: 16px;
		background: var(--control);
		padding: 10px 14px;
		font-size: 13px;
		line-height: 1.5;
		outline: none;
		box-shadow: inset 0 0 0 1px var(--hairline);
	}

	.signature-field:focus {
		box-shadow: inset 0 0 0 1.5px var(--accent);
	}

	.preview {
		display: flex;
		flex-direction: column;
		gap: 10px;
		border-radius: 16px;
		background: var(--surface);
		padding: 14px 16px;
		font-size: 14px;
		line-height: 1.55;
	}

	.preview .signature {
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}
</style>
