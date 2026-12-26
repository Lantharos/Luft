<script lang="ts">
	import { i18n } from '@luft/i18n';
	import User from '@luft/symbols/icons/user-round';
	import Glass from './Glass.svelte';
	import { faces, lockSettings, type Lock, type Place } from './lock.svelte';
	import Widget from './Widget.svelte';

	let { lock = lockSettings(), signIn = false }: { lock?: Lock; signIn?: boolean } = $props();
	let settings = $derived(lock.value);
	let face = $derived(settings['lock-screen-clock']);
	let ink = $derived(settings['lock-screen-clock-color']);
	let size = $derived(faces[face].height * (lock.size ?? settings['lock-screen-clock-size']) * 0.9);
	let material = $derived(settings['lock-screen-material']);
	const at = (place: Place) => {
		const [row, column] = place.split('-');
		return `grid-area: ${row === 'top' ? 1 : row === 'middle' ? 2 : 3} / ${column === 'start' ? 1 : column === 'center' ? 2 : 3}; align-self: ${row === 'top' ? 'start' : row === 'middle' ? 'center' : 'end'}; justify-self: ${column}; align-items: ${column}`;
	};
</script>

<span class={['scene', { light: !lock.dark }]} aria-hidden="true">
	<Glass picture={lock.picture} dark={lock.dark} {material} />
	<span class="content">
		<span class={['clock', { below: settings['lock-screen-date'] === 'below' }]} style={at(settings['lock-screen-clock-place'])} style:color={ink || undefined}>
			<span class="date">{lock.now.toLocaleDateString(i18n.formats, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
			<span class="time" style:font-family={faces[face].family} style:font-weight={faces[face].weight}
				style:font-size="{size * (signIn ? 0.5 : 1)}cqh" style:letter-spacing="{faces[face].tracking}em">{lock.time(face, true)}</span>
		</span>
		{#if signIn}
			<span class="person" style={at(settings['lock-screen-sign-in-place'])}>
				<span class="avatar"><User /></span>
				<span class="password"></span>
			</span>
		{:else}
			<span class="widgets" style={at(settings['lock-screen-widgets-place'])}>
				{#each settings['lock-screen-widgets'] as widget, index (index)}
					<Widget {widget} {lock} />
				{/each}
			</span>
		{/if}
	</span>
</span>

<style>
	.scene {
		display: block;
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		container-type: size;
	}
	.content {
		position: absolute;
		inset: 5cqh;
		display: grid;
		grid-template: repeat(3, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr));
		color: white;
	}
	.clock, .person {
		display: flex;
		width: max-content;
		flex-direction: column;
		gap: 2cqh;
	}
	.clock {
		color: #f8f5eb;
		text-shadow: 0 0.2cqh 1.4cqh #0003;
	}
	.light .clock { color: #24211e; }
	.below { flex-direction: column-reverse; }
	.date { font-size: 2.15cqh; font-weight: 500; }
	.time {
		white-space: pre;
		line-height: 0.77;
		font-variant-numeric: tabular-nums;
		transition: font-size var(--motion-standard) var(--ease-decelerate);
	}
	.widgets { display: flex; gap: 1.2cqh; font-size: 10cqh; }
	.avatar, .password {
		display: grid;
		place-items: center;
		border-radius: 99em;
		background: #0004;
	}
	.avatar { width: 10cqh; height: 10cqh; }
	.avatar :global(svg) { width: 50%; height: 50%; }
	.password { width: 27cqh; height: 4cqh; }
</style>
