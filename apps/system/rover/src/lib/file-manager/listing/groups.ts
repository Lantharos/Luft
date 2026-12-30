import { t } from '@luft/i18n';
import { month } from '@luft/ui';
import type { FileEntry, GroupBy } from '#lib/bindings.js';
import { fileKind } from '#lib/utils/kinds.js';
import { dateOf } from './entries';

import { group, type Section } from '../../../../adler/listing/grouping';
export type { Section } from '../../../../adler/listing/grouping';
export type Grouped = { entries: FileEntry[]; sections: Section[] | null };
export function groupEntries(entries: FileEntry[], groupBy: GroupBy, oldestFirst: boolean): Grouped {
	return group(entries, groupBy, oldestFirst, fileKind, dateOf, t, month);
}
