<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, Dialog } from '@luft/ui';
	import type { Target } from '#lib/bindings.js';
	import { install } from '#lib/state/install.svelte.js';

	let { target, onconfirm, onclose }: { target: Target; onconfirm: () => void; onclose: () => void } = $props();

	let drive = $derived(install.drive(target.drive));
	let meet = $derived(install.meet);
	let meetElsewhere = $derived(!!meet?.otherDrive && !!install.drive(meet.drive));
	let erasing = $derived(target.kind === 'whole' && drive?.partitions !== 0);

	let title = $derived.by(() => {
		if (!drive) return '';
		if (target.kind === 'whole') return t(erasing ? 'setup-confirm-erase-title' : 'setup-confirm-empty-title', { drive: drive.name });
		if (target.kind === 'alongside') return t('setup-confirm-shrink-title', { size: bytes(drive.windows!.size - target.size) });
		if (meet?.space && meetElsewhere) return t('setup-confirm-meet-drive-title', { drive: drive.name });
		return t(meet?.space ? 'setup-confirm-meet-title' : 'setup-confirm-free-title');
	});

	let description = $derived.by(() => {
		if (target.kind === 'whole') return t(erasing ? 'setup-confirm-erase-description' : 'setup-confirm-empty-description');
		return t('setup-confirm-install-description');
	});
</script>

{#if drive}
	<Dialog {title} {description} {onclose}>
		{#snippet actions()}
			<button type="button" class="button" onclick={onclose}>{t('setup-cancel')}</button>
			<button type="button" class="button {erasing ? 'danger' : 'primary'}" onclick={onconfirm}>{t(erasing ? 'setup-confirm-erase' : 'setup-confirm-install')}</button>
		{/snippet}
	</Dialog>
{/if}
