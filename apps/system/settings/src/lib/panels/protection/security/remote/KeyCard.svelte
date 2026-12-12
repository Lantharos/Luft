<script lang="ts">
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { t } from '@luft/i18n';
	import { MenuButton, MenuItem } from '@luft/ui';
	import type { AuthorizedKey } from '#lib/bindings.js';
	import { copy } from '#lib/components/values/clipboard.svelte.js';
	import FingerprintDots from '../FingerprintDots.svelte';
	import { keyKind, keyName } from './describe';

	let { key, onremove }: { key: AuthorizedKey; onremove: () => void } = $props();
</script>

<div class="key" style:--span={2}>
	<div class="flex items-start justify-between">
		<FingerprintDots fingerprint={key.fingerprint} />
		<MenuButton class="icon-button -mt-1.5 -mr-2" label={t('settings-remote-login-key-more', { name: keyName(key) })} align="end">
			{#snippet trigger()}<Ellipsis size={18} />{/snippet}
			{#snippet children(close)}
				<MenuItem onclick={() => (close(), copy(key.fingerprint))}>{t('settings-remote-login-key-copy-fingerprint')}</MenuItem>
				<MenuItem danger onclick={() => (close(), onremove())}>{t('settings-protection-remove')}</MenuItem>
			{/snippet}
		</MenuButton>
	</div>
	<div class="flex min-w-0 flex-col">
		<span class="truncate text-[15px] font-semibold" data-selectable>{keyName(key)}</span>
		<span class="truncate text-[13px] text-[var(--text-muted)]">{keyKind(key.kind)}</span>
	</div>
</div>

<style>
	.key {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 16px;
		padding: 16px 18px 17px;
		border-radius: 22px;
		background: var(--card);
	}
</style>
