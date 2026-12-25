import type { EditorState, Text } from '@codemirror/state';
import { t } from '@luft/i18n';
import { basename } from '@luft/ui';
import type { Stat } from '#lib/bindings.js';
import type { Indentation } from '#lib/editor/indentation.js';
import type { LineEnding } from './encodings';

export type DiskState = 'current' | 'changed' | 'deleted';

export function sameStat(a: Stat, b: Stat) {
	return a.modified === b.modified && a.size === b.size;
}

let untitledCount = 0;
let nextId = 0;

export class Document {
	readonly id: string;
	readonly untitled: number;
	path = $state<string | null>(null);
	dirty = $state(false);
	encoding = $state('utf-8');
	bom = $state(false);
	lineEnding = $state<LineEnding>('lf');
	indentation = $state<Indentation>({ tabs: true, width: 4 });
	language = $state<string | null>(null);
	disk = $state<DiskState>('current');
	stat: Stat | null = null;
	saved!: Text;
	savedFormat = '';
	state!: EditorState;
	top = 0;
	backup: string | null = null;
	saving = false;

	get name() {
		if (this.path) return basename(this.path);
		return this.untitled > 1 ? t('draft-untitled-numbered', { number: this.untitled }) : t('draft-untitled');
	}

	get format() {
		return `${this.encoding}:${this.bom}:${this.lineEnding}`;
	}

	markSaved(text: Text) {
		this.saved = text;
		this.savedFormat = this.format;
	}

	constructor(path: string | null, id?: string) {
		this.id = id ?? `${Date.now().toString(36)}-${(nextId++).toString(36)}`;
		this.path = path;
		this.untitled = path ? 0 : ++untitledCount;
	}
}
