<script lang="ts">
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { t } from '@luft/i18n';
	import { ago, MenuButton, MenuItem, Switch } from '@luft/ui';
	import type { SshKey } from '#lib/bindings.js';
	import FingerprintDots from '../../FingerprintDots.svelte';
	import { kind } from '../describe';

	interface Props {
		key: SshKey;
		label: string;
		busy: boolean;
		onload: () => void;
		oncopy: () => void;
		onremove: () => void;
		onconfirm: (confirm: boolean) => void;
	}

	let { key, label, busy, onload, oncopy, onremove, onconfirm }: Props = $props();

	let details = $derived([kind(key.kind), key.chip && t('settings-passwords-ssh-in-chip'), t('settings-passwords-ssh-added', { when: ago(key.added) })].filter(Boolean).join(' · '));
</script>

<div class={['key', { away: !key.loaded }]} style:--span={3}>
	<div class="flex items-start gap-3">
		<FingerprintDots fingerprint={key.fingerprint} />
		<span class="flex-1"></span>
		{#if !key.loaded}
			<button type="button" class="button -mt-1" disabled={busy} onclick={onload}>{t('settings-passwords-ssh-load')}</button>
		{/if}
		<MenuButton class="icon-button -mt-1.5 -mr-2" label={t('settings-passwords-ssh-more', { name: label })} align="end">
			{#snippet trigger()}<Ellipsis size={18} />{/snippet}
			{#snippet children(close)}
				<MenuItem onclick={() => (close(), oncopy())}>{t('settings-passwords-ssh-copy-public')}</MenuItem>
				<MenuItem danger onclick={() => (close(), onremove())}>{t('settings-protection-remove')}</MenuItem>
			{/snippet}
		</MenuButton>
	</div>
	<div class="flex min-w-0 flex-col">
		<span class="truncate text-[15px] font-semibold" data-selectable>{label}</span>
		<span class="truncate text-[13px] text-[var(--text-muted)]">{key.loaded ? details : t('settings-passwords-ssh-put-away')}</span>
	</div>
	<div class="flex items-center gap-3">
		<span class="flex-1 text-[13px] text-[var(--text-soft)]">{t('settings-passwords-ssh-confirm')}</span>
		<Switch label={t('settings-passwords-ssh-confirm-label', { name: label })} checked={key.confirm} disabled={busy} onchange={onconfirm} />
	</div>
</div>

<style>
	.key {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 14px;
		padding: 16px 18px 15px;
		border-radius: 22px;
		background: var(--card);
	}

	.away :global(.dots) {
		filter: grayscale(1);
		opacity: 0.6;
	}
</style>
