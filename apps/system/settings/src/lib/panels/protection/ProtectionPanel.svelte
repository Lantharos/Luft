<script lang="ts">
	import { onDestroy } from 'svelte';
	import { t } from '@luft/i18n';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import Overview, { type Page } from './Overview.svelte';
	import SharingPage from './privacy/sharing/SharingPage.svelte';
	import EncryptionPage from './security/encryption/EncryptionPage.svelte';
	import UnlockDialog from './security/encryption/unlocking/UnlockDialog.svelte';
	import { unlockPrompt } from './security/encryption/unlocking/unlock.svelte';
	import KeyringPage from './security/keyring/KeyringPage.svelte';
	import { KeyringState } from './security/keyring/state.svelte';
	import ProtectionsSection from './security/protections/ProtectionsSection.svelte';
	import RemoteLoginPage from './security/remote/RemoteLoginPage.svelte';
	import { RemoteLoginState } from './security/remote/state.svelte';
	import SecureBootPage from './security/secureboot/SecureBootPage.svelte';
	import { SecurityState } from './security/state.svelte';

	const security = new SecurityState();
	const keyring = new KeyringState();
	const remote = new RemoteLoginState();

	const close = () => (app.section = null);
	const open = (page: Page) => (app.section = page);

	void security.start();
	void keyring.load();
	void remote.load();
	onDestroy(() => {
		security.stop();
		keyring.stop();
		remote.stop();
	});
</script>

{#if security.trust && app.section === 'encryption'}
	<EncryptionPage trust={security.trust} onclose={close} />
{:else if security.trust && app.section === 'secure-boot'}
	<SecureBootPage trust={security.trust} onclose={close} />
{:else if app.section === 'keyring'}
	<KeyringPage {keyring} fingerprintReader={security.fingerprintReader} onclose={close} />
{:else if remote.current && app.section === 'remote-login'}
	<RemoteLoginPage {remote} current={remote.current} onclose={close} />
{:else if app.section === 'sharing'}
	<SharingPage onclose={close} />
{:else if app.section === 'protections'}
	<SubPage title={t('settings-security-protections')} onclose={close}>
		<ProtectionsSection {security} onsecureboot={() => open('secure-boot')} />
	</SubPage>
{:else}
	<Overview {security} {keyring} {remote} onopen={open} />
{/if}

{#if unlockPrompt.request}
	<UnlockDialog rejected={unlockPrompt.request.rejected} />
{/if}
