<script lang="ts">
	import { t } from '@luft/i18n';
	import { PASSWORD_MINIMUM, PasswordField, passwordStrength, StrengthMeter } from '@luft/ui';

	interface Props {
		password: string;
		ready: boolean;
		onsubmit: () => void;
	}

	let { password = $bindable(), ready = $bindable(), onsubmit }: Props = $props();

	let confirmation = $state('');
	let field = $state<PasswordField>();

	let strength = $derived(password ? passwordStrength(password, []) : null);
	let mismatch = $derived(confirmation.length >= password.length && confirmation !== password ? t('rover-encrypt-mismatch') : '');

	$effect(() => {
		ready = password.length >= PASSWORD_MINIMUM && confirmation === password;
	});

	$effect(() => field?.focus());

	export function focus() {
		field?.focus();
	}

	const enter = (event: KeyboardEvent) => event.key === 'Enter' && onsubmit();
</script>

<div class="flex flex-col gap-2">
	<PasswordField bind:this={field} label={t('rover-encrypt-password')} showLabel bind:value={password} autocomplete="new-password" live onkeydown={enter} />
	{#if strength}
		<StrengthMeter {strength} />
	{/if}
</div>
<PasswordField label={t('rover-encrypt-confirm')} showLabel bind:value={confirmation} autocomplete="new-password" error={mismatch} live onkeydown={enter} />
