import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'replace_async');
Gio._promisify(Gio.File.prototype, 'read_async');
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async');
Gio._promisify(Gio.OutputStream.prototype, 'write_bytes_async');
Gio._promisify(Gio.OutputStream.prototype, 'splice_async');
Gio._promisify(Gio.OutputStream.prototype, 'close_async');

const BLOCK = 512;
const CHUNK = 64 * 1024;
const NAME = 100;
const LONG_NAME = '././@LongLink';
const MAX_BYTES = 4 * 1024 ** 3;
const MAX_ENTRIES = 10_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface Packed {
  name: string;
  data?: Uint8Array;
  file?: Gio.File;
}

export class Unreadable extends Error {}

async function writeAll(stream: Gio.OutputStream, data: Uint8Array): Promise<void> {
  for (let written = 0; written < data.length;)
    written += await stream.write_bytes_async(new GLib.Bytes(data.subarray(written)), GLib.PRIORITY_LOW, null);
}

const padding = (size: number) => new Uint8Array((BLOCK - size % BLOCK) % BLOCK);

function field(header: Uint8Array, offset: number, length: number, text: string): void {
  header.set(encoder.encode(text).subarray(0, length), offset);
}

function header(name: string, size: number, type: string): Uint8Array {
  const block = new Uint8Array(BLOCK);
  field(block, 0, NAME, name);
  field(block, 100, 8, '0000644\0');
  field(block, 108, 8, '0000000\0');
  field(block, 116, 8, '0000000\0');
  field(block, 124, 12, `${size.toString(8).padStart(11, '0')}\0`);
  field(block, 136, 12, `${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`);
  field(block, 148, 8, '        ');
  field(block, 156, 1, type);
  field(block, 257, 8, 'ustar  \0');
  const sum = block.reduce((total, byte) => total + byte, 0);
  field(block, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
  return block;
}

async function writeHeader(stream: Gio.OutputStream, name: string, size: number): Promise<void> {
  const bytes = encoder.encode(name);
  if (bytes.length >= NAME) {
    const long = new Uint8Array([...bytes, 0]);
    await writeAll(stream, header(LONG_NAME, long.length, 'L'));
    await writeAll(stream, long);
    await writeAll(stream, padding(long.length));
  }
  await writeAll(stream, header(name, size, '0'));
}

/** Writes a tar archive of what's given, copying files a piece at a time. */
export async function writeTar(target: Gio.File, entries: Packed[]): Promise<void> {
  const stream = await target.replace_async(null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, GLib.PRIORITY_LOW, null);
  for (const { name, data, file } of entries) {
    const size = data ? data.length : file!.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size();
    await writeHeader(stream, name, size);
    if (data) await writeAll(stream, data);
    else await stream.splice_async(await file!.read_async(GLib.PRIORITY_LOW, null), Gio.OutputStreamSpliceFlags.CLOSE_SOURCE, GLib.PRIORITY_LOW, null);
    await writeAll(stream, padding(size));
  }
  await writeAll(stream, new Uint8Array(2 * BLOCK));
  await stream.close_async(GLib.PRIORITY_LOW, null);
}

async function readExactly(stream: Gio.InputStream, length: number): Promise<Uint8Array> {
  const data = new Uint8Array(length);
  for (let read = 0; read < length;) {
    const bytes = (await stream.read_bytes_async(Math.min(CHUNK, length - read), GLib.PRIORITY_LOW, null)).toArray();
    if (!bytes.length) throw new Unreadable('The archive ends early');
    data.set(bytes, read);
    read += bytes.length;
  }
  return data;
}

async function copyOut(stream: Gio.InputStream, length: number, target: Gio.File): Promise<void> {
  const out = await target.replace_async(null, false, Gio.FileCreateFlags.NONE, GLib.PRIORITY_LOW, null);
  for (let left = length; left > 0;) {
    const piece = await readExactly(stream, Math.min(CHUNK, left));
    await writeAll(out, piece);
    left -= piece.length;
  }
  await out.close_async(GLib.PRIORITY_LOW, null);
}

const text = (block: Uint8Array, offset: number, length: number) => {
  const slice = block.subarray(offset, offset + length);
  const end = slice.indexOf(0);
  return decoder.decode(end < 0 ? slice : slice.subarray(0, end));
};

function sizeOf(block: Uint8Array): number {
  const size = Number.parseInt(text(block, 124, 12).trim() || '0', 8);
  if (!Number.isSafeInteger(size) || size < 0) throw new Unreadable('An entry has no readable size');
  return size;
}

/**
 * Reads a tar archive's regular files, handing each name to `place` for where it goes. Anything else in it, such as a
 * link, makes it unreadable, and so does reaching the limits on its size or its number of entries.
 */
export async function readTar(archive: Gio.File, place: (name: string) => Gio.File | null): Promise<void> {
  const stream = await archive.read_async(GLib.PRIORITY_LOW, null);
  let longName: string | null = null;
  let total = 0;
  for (let entries = 0; ; entries++) {
    if (entries > MAX_ENTRIES) throw new Unreadable('The archive holds too much');
    const block = await readExactly(stream, BLOCK);
    if (block.every(byte => byte === 0)) break;
    const size = sizeOf(block);
    total += size;
    if (total > MAX_BYTES) throw new Unreadable('The archive is too large');
    const type = String.fromCharCode(block[156]);
    const prefix = text(block, 257, 6).startsWith('ustar\0') ? text(block, 345, 155) : '';
    const name = longName ?? (prefix ? `${prefix}/${text(block, 0, NAME)}` : text(block, 0, NAME));
    longName = null;
    if (type === 'L') {
      longName = text(await readExactly(stream, size), 0, size);
    } else if (type === '0' || type === '\0') {
      const target = place(name);
      if (!target) throw new Unreadable(`The archive holds ${name}`);
      await copyOut(stream, size, target);
    } else if (type !== '5' || size) {
      throw new Unreadable(`The archive holds ${name}, which isn't a file`);
    }
    await readExactly(stream, padding(size).length);
  }
  stream.close(null);
}
