import {checks} from '../lib/check.js';
import {styled} from '../lib/actors.js';
import {capture} from '../lib/screenshots.js';
import {settled} from '../lib/wait.js';
import {fillDesktop, iconShown, withDesktop} from './lib/desktop.js';

const {require} = checks('desktop icons');
const AGE = 'age-encryption.org/v1\n';
const FILES = {'Passport.pdf.age': AGE, 'Taxes.vault': null, 'Taxes.vault/unlock.age': AGE, 'Holiday.txt': 'Ferry at 7\n'};

const locked = (name: string) => styled('kestrel-desktop-lock').some(mark => mark.get_parent()?.get_parent()?.accessible_name === name);

export async function run() {
  fillDesktop(FILES);
  await withDesktop({arrangement: 'grid', drives: false, network: false, home: false, trash: false}, async () => {
    for (const name of ['Passport.pdf', 'Taxes', 'Holiday.txt']) await iconShown(name);
    await settled();
    require(locked('Passport.pdf'), 'an encrypted file on the desktop shows its own name and a lock');
    require(locked('Taxes'), 'a locked vault on the desktop shows its own name and a lock');
    require(!locked('Holiday.txt'), 'a plain file shows no lock');
    await capture('desktop-icons-locked');
  });
}
