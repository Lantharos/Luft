import { git } from '../affected/range';
import { PINS, pinned, repository } from '../affected/stack';
import { place, stackPlace } from './places';
import { busiest, markdown, merge, type Place, type Section } from './sections';

const NOTICE = 'os/migration/notice.txt';

function notice(revision: string): Section[] {
	if (!git('diff', '--name-only', revision, 'HEAD', '--', NOTICE)) return [];
	return [{ area: 'desktop', title: 'Before you update', changes: git('show', `HEAD:${NOTICE}`)!.split('\n') }];
}

type Commit = { time: number; section: Section };

function commits(range: string, placeOf: (path: string) => Place | undefined, ...repository: string[]): Commit[] {
	const log = git(...repository, 'log', '--no-merges', '--no-renames', '--format=%x00%ct%n%s', '--name-only', range) ?? '';
	return log
		.split('\0')
		.filter(Boolean)
		.flatMap((commit) => {
			const [time, subject, ...files] = commit.trim().split('\n');
			const found = busiest(files.filter(Boolean).flatMap((file) => placeOf(file) ?? []));
			return found ? [{ time: Number(time), section: { ...found, changes: [subject] } }] : [];
		});
}

function stackCommits(revision: string): Commit[] {
	const before = git('show', `${revision}:${PINS}`);
	const after = git('show', `HEAD:${PINS}`);
	if (!before || !after) return [];
	return ['Kestrel', 'Adler', 'Roof'].flatMap((name) => {
		const [from, to] = [pinned(before, name), pinned(after, name)];
		return from === to ? [] : commits(`${from}..${to}`, stackPlace, '-C', repository(name, to, 'history'));
	});
}

function since(revision: string): Section[] {
	const changes = new Map<string, Commit>();
	for (const commit of [...stackCommits(revision), ...commits(`${revision}..HEAD`, place)]) {
		const [subject] = commit.section.changes;
		if (!changes.has(subject)) changes.set(subject, commit);
	}
	const newest = [...changes.values()].sort((left, right) => right.time - left.time);
	return merge([notice(revision), ...newest.map(({ section }) => [section])]);
}

const input = async () => (await Bun.stdin.text()).split('\n').filter(Boolean);

const [command, argument = ''] = process.argv.slice(2);

switch (command) {
	case 'since':
		console.log(JSON.stringify(since(argument)));
		break;
	case 'merge':
		console.log(JSON.stringify(merge((await input()).map((line) => JSON.parse(line)))));
		break;
	case 'markdown':
		process.stdout.write(markdown(JSON.parse((await input()).join('\n'))));
		break;
	default:
		throw new Error('Usage: changelog since REVISION | merge < SECTION LISTS | markdown < SECTIONS');
}
