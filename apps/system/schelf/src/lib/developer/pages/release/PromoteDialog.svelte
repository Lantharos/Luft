<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { Dialog, Select } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { channelName } from '../../../../../adler/store/channels.ts';
	import { act } from '../../state/act';
	import { changed } from '../../state/reads';
	import type { Release } from '../../../../../adler/developer/types';

	let { id, release, channels, onclose }: { id: string; release: Release; channels: string[]; onclose: () => void } = $props();

	let channel = $state(untrack(() => channels[0]));
	let busy = $state(false);

	async function promote() {
		busy = true;
		const promoted = await act(commands.developerPromote({ id, release: release.id, channel }), t('developer-promote-done', { version: release.version, channel: channelName(channel) }));
		busy = false;
		if (!promoted) return;
		changed(id);
		onclose();
	}
</script>

<Dialog title={t('developer-promote-title', { version: release.version })} {onclose}>
	<Select label={t('developer-promote-channel')} options={channels.map((value) => ({ value, label: channelName(value) }))} value={channel} onchange={(value) => (channel = value)} />
	{#snippet actions()}
		<button type="button" class="button" disabled={busy} onclick={onclose}>{t('developer-cancel')}</button>
		<button type="button" class="button primary" disabled={busy} onclick={promote}>{t('developer-promote-offer')}</button>
	{/snippet}
</Dialog>
