<script lang="ts" module>
	import { SvelteMap } from 'svelte/reactivity';

	const pictures = new SvelteMap<string, string>();
</script>

<script lang="ts">
	import { t } from '@luft/i18n';
	import { ContextMenu, dateTime, MenuItem, Spinner, tooltip } from '@luft/ui';
	import Plus from '@luft/symbols/icons/plus';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { snapshotName } from '#lib/format.js';
	import { commands, type Machine, type Snapshot } from '#lib/bindings.js';
	import { dialogs, type Dialog } from '#lib/state/dialogs.svelte.js';
	import { machines } from '#lib/state/machines.svelte.js';

	interface Props {
		machine: Machine;
		all?: boolean;
	}

	let { machine, all = false }: Props = $props();

	const VISIBLE = 4;

	let menu = $state.raw<{ snapshot: Snapshot; at: { x: number; y: number } } | null>(null);
	let taking = $state(false);

	let newest = $derived(machine.snapshots.toSorted((a, b) => b.created - a.created));
	let shown = $derived(all ? newest : newest.slice(0, VISIBLE));
	let canTake = $derived(!all && machine.graphics !== 'accelerated' && machine.state !== 'preparing');

	$effect(() => {
		const id = machine.id;
		for (const snapshot of shown) {
			const key = `${id}/${snapshot.id}`;
			if (pictures.has(key)) continue;
			pictures.set(key, '');
			void commands
				.snapshotPicture({ id, snapshot: snapshot.id })
				.then((picture) => picture && pictures.set(key, picture))
				.catch(() => {});
		}
	});

	function open(snapshot: Snapshot, event: MouseEvent) {
		event.preventDefault();
		const at = event.detail === 0 ? (event.currentTarget as HTMLElement).getBoundingClientRect() : null;
		menu = { snapshot, at: at ? { x: at.left, y: at.bottom + 6 } : { x: event.clientX, y: event.clientY } };
	}

	function ask(dialog: Dialog) {
		dialogs.open(dialog);
		menu = null;
	}

	async function take() {
		taking = true;
		await machines.run(() => commands.snapshot({ id: machine.id, name: snapshotName() }));
		taking = false;
	}
</script>

<div class={['snapshots', { all }]}>
	{#each shown as snapshot (snapshot.id)}
		{const picture = $derived(pictures.get(`${machine.id}/${snapshot.id}`))}
		<button type="button" class="snap" onclick={(event) => open(snapshot, event)} oncontextmenu={(event) => open(snapshot, event)} {@attach tooltip(dateTime(snapshot.created))}>
			<span class="picture" style:background-image={picture ? `url("${picture}")` : undefined}></span>
			<span class="name">{snapshot.name}</span>
		</button>
	{/each}
	{#if !all && newest.length > VISIBLE}
		<button type="button" class="snap add" onclick={() => dialogs.open({ kind: 'snapshots', id: machine.id })}>
			<span class="picture"><Ellipsis size={16} /></span>
			<span class="name">{t('terrarium-snapshots-all')}</span>
		</button>
	{/if}
	{#if canTake}
		<button type="button" class="snap add" disabled={taking} onclick={take}>
			<span class="picture">
				{#if taking}<Spinner size={16} />{:else}<Plus size={16} />{/if}
			</span>
			<span class="name">{t('terrarium-snapshot-short')}</span>
		</button>
	{/if}
</div>

{#if menu}
	{const { snapshot } = $derived(menu)}
	<ContextMenu at={menu.at} onclose={() => (menu = null)}>
		<MenuItem onclick={() => ask({ kind: 'restore', machine, snapshot })}>{t('terrarium-restore')}</MenuItem>
		<MenuItem danger onclick={() => ask({ kind: 'delete-snapshot', machine, snapshot })}>{t('terrarium-delete-snapshot')}</MenuItem>
	</ContextMenu>
{/if}

<style>
	.snapshots {
		display: flex;
		margin-left: auto;
		align-items: flex-start;
		gap: 10px;
	}

	.all {
		margin-left: 0;
		flex-wrap: wrap;
	}

	.snap {
		display: flex;
		width: 92px;
		flex-direction: column;
		gap: 5px;
		border-radius: 8px;
		text-align: left;
	}

	.picture {
		display: grid;
		height: 52px;
		place-items: center;
		border-radius: 7px;
		background: #000 center / cover;
		box-shadow: 0 0 0 1px var(--screen-edge);
		transition: filter var(--motion-tap) var(--ease-decelerate);
	}

	.snap:hover .picture {
		filter: brightness(1.12);
	}

	.add .picture {
		background: var(--surface);
		color: var(--text-muted);
		box-shadow: none;
	}

	.add:hover:not(:disabled) .picture {
		background: var(--surface-hover);
		filter: none;
	}

	.name {
		overflow: hidden;
		color: var(--text-muted);
		font-size: 11.5px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
