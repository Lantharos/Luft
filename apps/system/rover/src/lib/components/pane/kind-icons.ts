import Archive from '@luft/symbols/icons/archive';
import Globe from '@luft/symbols/icons/globe';
import LayoutGrid from '@luft/symbols/icons/layout-grid';
import ListChecks from '@luft/symbols/icons/list-checks';
import Monitor from '@luft/symbols/icons/monitor';
import Shapes from '@luft/symbols/icons/shapes';
import Code from '@luft/symbols/icons/code';
import File from '@luft/symbols/icons/file';
import FileText from '@luft/symbols/icons/file-text';
import Folder from '@luft/symbols/icons/folder';
import Image from '@luft/symbols/icons/image';
import Music from '@luft/symbols/icons/music';
import Package from '@luft/symbols/icons/package';
import Video from '@luft/symbols/icons/video';
import type { Component } from 'svelte';
import type { DocumentKind } from '#lib/bindings.js';
import type { FileKind } from '#lib/utils/kinds.js';

export const KIND_ICONS: Record<FileKind, Component> = {
	folder: Folder,
	file: File,
	image: Image,
	video: Video,
	audio: Music,
	archive: Archive,
	code: Code,
	document: FileText,
	package: Package
};

export const DOCUMENT_ART: Record<DocumentKind, { symbol: Component; tone: string }> = {
	document: { symbol: FileText, tone: 'media' },
	spreadsheet: { symbol: LayoutGrid, tone: 'package' },
	presentation: { symbol: Monitor, tone: 'archive' },
	drawing: { symbol: Shapes, tone: 'code' },
	form: { symbol: ListChecks, tone: 'code' },
	other: { symbol: Globe, tone: 'file' }
};
