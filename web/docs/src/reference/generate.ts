import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { writeInterfaces } from './dbus';
import { writeProtocols } from './wayland';

const repository = join(import.meta.dir, '../../../..');
const output = join(import.meta.dir, '../content/docs/build/reference');

rmSync(output, { recursive: true, force: true });
await writeProtocols(join(repository, 'kestrel/compositor'), join(output, 'protocols'));
writeInterfaces(join(repository, 'packages/dbus/introspection'), join(repository, 'kestrel/engine/data/dbus-interfaces'), join(output, 'dbus'));
