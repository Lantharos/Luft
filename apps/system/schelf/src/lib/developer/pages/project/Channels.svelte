<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section } from '@luft/ui';
	import { channelName } from '../../../../../adler/store/channels.ts';
	import { navigation } from '#lib/state/navigation.svelte.js';
	import Loaded from '../../components/Loaded.svelte';
	import { liveOn } from '../../format';
	import type { Resource } from '../../state/resource.svelte';
	import type { Channel, Project, Releases, ReleaseSummary } from '../../../../../adler/developer/types';
	import Rollout from '../release/Rollout.svelte';

	let { project, releases }: { project: Project; releases: Resource<Releases> } = $props();

	function facts(channel: Channel) {
		return t('developer-channels-facts', {
			gradual: channel.gradual ? 'yes' : 'no',
			keep: channel.keep ?? 0,
			ended: channel.ended_into ? 'yes' : 'no',
			endedInto: channel.ended_into ? channelName(channel.ended_into) : ''
		});
	}

	function show(release: ReleaseSummary) {
		navigation.push({ page: 'release', id: project.app.id, release: release.id, version: release.version });
	}
</script>

<Loaded resource={releases}>
	{#snippet children(list)}
		{#each project.channels as channel (channel.name)}
			{const live = $derived(liveOn(list, channel.name))}
			<Section title={channelName(channel.name)}>
				<Row title={live ? live.version : t('developer-nothing-yet')} description={facts(channel)} onclick={live ? () => show(live) : undefined}>
					{#if channel.invite_only}
						<span>{t('developer-invite-only')}</span>
					{/if}
				</Row>
				{#if live?.status === 'rolling-out'}
					<Rollout id={project.app.id} release={live} />
				{/if}
				{#if channel.invite_only}
					<Row title={t('developer-channels-people')}>
						<button type="button" class="button" onclick={() => navigation.open({ page: 'project', id: project.app.id, tab: 'people' })}>{t('developer-show')}</button>
					</Row>
				{/if}
			</Section>
		{/each}
		<p class="-mt-3 px-2 text-[13px] text-[var(--text-muted)]">{t('developer-channels-where')}</p>
	{/snippet}
</Loaded>
