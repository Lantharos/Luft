<script lang="ts">
	import { i18n, t } from '@luft/i18n';
	import { AppIcon, Dialog, Row, Switch } from '@luft/ui';
	import type { AppAccess, SandboxDevice, Switchable } from '#lib/bindings.js';
	import PlacesRows from './PlacesRows.svelte';
	import type { Permissions } from './permissions.svelte';

	let { app, permissions }: { app: AppAccess; permissions: Permissions } = $props();

	let expanded = $state(false);

	const SWITCHES: { kind: Switchable; label: string }[] = [
		{ kind: 'location', label: 'settings-apps-location' },
		{ kind: 'camera', label: 'settings-apps-camera' },
		{ kind: 'clipboard', label: 'settings-apps-clipboard' }
	];
	const DEVICES: { device: SandboxDevice; label: string; hint: string }[] = [
		{ device: 'usb', label: 'settings-apps-usb', hint: 'settings-apps-usb-hint' },
		{ device: 'serial', label: 'settings-apps-serial', hint: 'settings-apps-serial-hint' }
	];

	const folders = $derived(app.folders.length + app.readOnlyFolders.length);
	const granted = $derived([
		...SWITCHES.filter(({ kind }) => app[kind]).map(({ label }) => t(label)),
		...(app.microphone ? [t('settings-apps-microphone')] : []),
		...(app.passwords?.allowed ? [t('settings-apps-passwords')] : []),
		...(app.drives.length ? [t('settings-apps-drives-count', { count: app.drives.length })] : []),
		...(folders ? [t('settings-apps-folders-count', { count: folders })] : []),
		...DEVICES.filter(({ device }) => app.devices.includes(device)).map(({ label }) => t(label)),
		...(app.services.length ? [t('settings-apps-services-count', { count: app.services.length })] : []),
		...(app.fullAccess ? [t('settings-apps-full-access')] : [])
	]);
	const summary = $derived(
		granted.length ? new Intl.ListFormat(i18n.formats, { type: 'conjunction' }).format(granted) : t('settings-apps-sandbox-only')
	);
</script>

<button type="button" class="permission" style:--span={3} onclick={() => (expanded = true)}>
	<AppIcon icon={app.icon} id={app.id} size={34} />
	<span class="flex min-w-0 flex-1 flex-col">
		<span class="truncate text-[14px] text-[var(--text)]">{app.name}</span>
		<span class="line-clamp-2 text-[12.5px] text-[var(--text-muted)]">{summary}</span>
	</span>
</button>

{#if expanded}
	<Dialog title={app.name} wide onclose={() => (expanded = false)}>
		<div class="row-group">
			{#each SWITCHES as { kind, label } (kind)}
				{#if app[kind] !== null && !(app.appImage && kind === 'camera')}
					<Row title={t(label)}>
						<Switch label={t(label)} checked={app[kind] ?? false} disabled={permissions.busy} onchange={(on) => permissions.toggle(kind, app, on)} />
					</Row>
				{/if}
			{/each}
			{#if app.passwords}
				<Row title={t('settings-apps-passwords')} description={t('settings-apps-permissions-allowed', app.passwords)}>
					<button
						type="button"
						class="button"
						aria-label={t('settings-apps-passwords-forget-app', { app: app.name })}
						disabled={permissions.busy}
						onclick={() => permissions.forgetPasswords(app)}
					>
						{t('settings-apps-passwords-forget')}
					</button>
				</Row>
			{/if}
			{#if (app.appImage || app.flatpak) && !app.fullAccess}
				<PlacesRows {app} {permissions} />
			{/if}
			{#if app.appImage && !app.fullAccess}
				<Row title={t('settings-apps-microphone')} description={t('settings-apps-microphone-hint')}>
					<Switch label={t('settings-apps-microphone')} checked={app.microphone} disabled={permissions.busy} onchange={(on) => permissions.setSwitch(app, 'microphone', on)} />
				</Row>
				<Row title={t('settings-apps-camera')} description={t('settings-apps-camera-hint')}>
					<Switch label={t('settings-apps-camera')} checked={app.camera ?? false} disabled={permissions.busy} onchange={(on) => permissions.setSwitch(app, 'camera', on)} />
				</Row>
				<Row title={t('settings-apps-downloads')} description={t('settings-apps-downloads-hint')}>
					<Switch label={t('settings-apps-downloads')} checked={app.downloads} disabled={permissions.busy} onchange={(on) => permissions.setSwitch(app, 'downloads', on)} />
				</Row>
				<Row title={t('settings-apps-internet')} description={t('settings-apps-internet-hint')}>
					<Switch label={t('settings-apps-internet')} checked={app.online} disabled={permissions.busy} onchange={(on) => permissions.setSwitch(app, 'internet', on)} />
				</Row>
				<Row title={t('settings-apps-x11')} description={t('settings-apps-x11-hint')}>
					<Switch label={t('settings-apps-x11')} checked={app.x11} disabled={permissions.busy} onchange={(on) => permissions.setSwitch(app, 'x11', on)} />
				</Row>
				{#each app.services as service (service)}
					<Row title={service} description={t('settings-apps-service-hint')} truncate>
						<button
							type="button"
							class="button"
							aria-label={t('settings-apps-service-remove-app', { service })}
							disabled={permissions.busy}
							onclick={() => permissions.removeService(app, service)}
						>
							{t('settings-apps-service-remove')}
						</button>
					</Row>
				{/each}
				{#each DEVICES as { device, label, hint } (device)}
					<Row title={t(label)} description={t(hint)}>
						<Switch
							label={t(label)}
							checked={app.devices.includes(device)}
							disabled={permissions.busy}
							onchange={(on) => permissions.setDevice(app, device, on)}
						/>
					</Row>
				{/each}
			{/if}
			{#if app.fullAccess}
				<Row title={t('settings-apps-full-access')} description={t('settings-apps-full-access-hint')}>
					<button
						type="button"
						class="button"
						aria-label={t('settings-apps-full-access-remove-app', { app: app.name })}
						disabled={permissions.busy}
						onclick={() => permissions.revokeFullAccess(app)}
					>
						{t('settings-apps-full-access-remove')}
					</button>
				</Row>
			{:else}
				<Row title={t('settings-apps-full-access')} description={t('settings-apps-full-access-off')}>
					<button type="button" class="button" disabled={permissions.busy} onclick={() => permissions.askForFullAccess(app)}>
						{t('settings-apps-full-access-give')}
					</button>
				</Row>
			{/if}
		</div>
		{#snippet actions()}
			<button type="button" class="button primary" onclick={() => (expanded = false)}>{t('settings-more-done')}</button>
		{/snippet}
	</Dialog>
{/if}

<style>
	.permission {
		display: flex;
		min-width: 0;
		min-height: 68px;
		align-items: center;
		gap: 12px;
		padding: 12px 16px 12px 14px;
		border-radius: 18px;
		background: var(--card);
		text-align: left;
		transition: background-color var(--motion-tap) var(--ease-decelerate);
	}

	.permission:hover {
		background: var(--card-hover);
	}
</style>
