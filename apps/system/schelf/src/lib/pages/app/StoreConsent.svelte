<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes } from '@luft/ui';
	import type { AskedAccess } from '#lib/app/jobs.js';
	import { fullAccessAbilities } from '#lib/app/fullAccess.js';
	import { abilities, insideLuftAbilities } from '#lib/app/extensionAccess.js';
	import { describe } from '#lib/app/permissions.js';
	import ConsentDialog from '#lib/components/ConsentDialog.svelte';

	interface Props {
		asked: AskedAccess;
		updating?: boolean;
		/** The app that another one takes the place of. */
		replaced?: string | null;
		movesInside?: boolean;
		onconfirm: (fullAccess: boolean) => void;
		onclose: () => void;
	}

	let { asked, updating = false, replaced = null, movesInside = false, onconfirm, onclose }: Props = $props();

	const access = $derived(
		asked.extension ? abilities(asked.extension).map((ability) => ({ ...ability, description: '', notable: false })) : asked.access ? describe(asked.access) : null
	);
	const reason = $derived(asked.declared?.unsandboxed);
	const note = $derived(asked.size ? t('app-consent-size', { size: bytes(asked.size) }) : undefined);
	const widening = $derived(updating && !replaced);

	function title(full: boolean) {
		if (replaced) return t(full ? 'app-consent-replace-full-title' : 'app-consent-replace-title', { name: replaced, replacement: asked.name });
		if (full) return t(updating ? 'app-consent-update-full-title' : 'app-consent-install-full-title', { name: asked.name });
		return t(updating ? 'app-consent-update-title' : 'app-consent-install-title', { name: asked.name });
	}
</script>

{#if movesInside}
	<ConsentDialog
		title={t('app-consent-inside-title', { name: asked.name })}
		description={t('app-consent-inside-description', { name: asked.name })}
		facts={insideLuftAbilities()}
		{note}
		confirm={t('app-consent-inside-confirm')}
		onconfirm={() => onconfirm(false)}
		{onclose}
	/>
{:else if access}
	<ConsentDialog
		title={title(false)}
		description={t(
			widening ? 'app-consent-update-description' : asked.extension ? (asked.inShell ? 'app-consent-approved' : 'app-consent-extension-sandboxed') : 'app-consent-sandboxed',
			{ name: asked.name }
		)}
		{access}
		{note}
		confirm={t(replaced ? 'app-consent-replace' : updating ? 'app-consent-update' : 'app-consent-install')}
		onconfirm={() => onconfirm(false)}
		{onclose}
	/>
{:else}
	<ConsentDialog
		title={title(true)}
		description={asked.installer === 'appimage'
			? reason
				? t('app-consent-full-declared-file', { name: asked.name, reason })
				: t('app-consent-full-unsandboxed-file', { name: asked.name })
			: reason
				? t('app-consent-full-declared', { name: asked.name, reason })
				: t('app-consent-full-unsandboxed', { name: asked.name })}
		facts={fullAccessAbilities()}
		{note}
		confirm={t(replaced ? 'app-consent-replace-full' : updating ? 'app-consent-update-full' : 'app-consent-install-full')}
		danger
		onconfirm={() => onconfirm(true)}
		{onclose}
	/>
{/if}
