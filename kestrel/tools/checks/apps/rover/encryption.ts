import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import type {LuftApp} from '../../lib/apps/luftApp.js';
import {checks} from '../../lib/check.js';
import {call} from '../../lib/dbus.js';
import {press, type} from '../../lib/input/input.js';
import {lock, unlock} from '../../lockScreen/lib/shield.js';
import {changes} from '../lib/apps.js';
import {children, exists, read, removeTree, write} from '../lib/files.js';

const {require, eventually} = checks('Luft app');
const PASSWORD = 'harbour lights at dusk';
const NOTE = 'Ferry at 7, bring the tickets\n';
const EDITED = 'Ferry at 8, the tickets are in the blue bag\n';
const PHOTO = 'not really a photo\n';
const VIEWER = 'rover-encryption-viewer.desktop';
const SAVE_KEY = 'Save to a file…';
const CHANGE_LOCK: [string, string] = ['More', 'Change password or key…'];
const SHARE_ENCRYPTED: [string, string] = ['Share', 'Share encrypted…'];
const SETTLED = 30000;

type Open = (app: LuftApp, path: string) => Promise<void>;

const path = (...parts: string[]) => GLib.build_filenamev(parts);
const opened = () => path(GLib.getenv('KESTREL_APP_RUNTIME_DIR')!, 'rover-open');
const copies = () => children(opened()).filter(info => info.get_file_type() === Gio.FileType.DIRECTORY);

const CHOOSER = ['org.freedesktop.impl.portal.desktop.rover', '/org/freedesktop/portal/desktop', 'com.lantharos.KestrelChecks.FileChooser'] as const;
const BESIDE = 'Keeping the key next to what it opens defeats it.';

function answerSave(target: string) {
  return call(...CHOOSER, 'Answer', new GLib.Variant('(s)', [Gio.File.new_for_path(target).get_uri()]));
}

const chooserStart = async () => (await call(...CHOOSER, 'Folder', null, '(s)')).deepUnpack<[string]>()[0];

/** A stand-in for the app that opens text: it notes the path it was handed and keeps the file open until told to stop. */
function useViewer(folder: string) {
  const marker = path(folder, 'viewer-opened');
  const script = path(folder, 'viewer.sh');
  write(script, `#!/bin/sh\nprintf '%s' "$1" > '${marker}'\nexec 3<"$1"\nwhile [ -e '${marker}' ]; do sleep 0.2; done\n`);
  GLib.chmod(script, 0o755);
  write(path(GLib.get_user_data_dir(), 'applications', VIEWER), `[Desktop Entry]\nType=Application\nName=Viewer\nExec="${script}" %f\nMimeType=text/plain;\nNoDisplay=true\n`);
  const defaults = path(GLib.get_user_config_dir(), 'mimeapps.list');
  const before = exists(defaults) ? read(defaults) : null;
  write(defaults, `[Default Applications]\ntext/plain=${VIEWER}\n`);
  return {
    marker,
    restore() {
      GLib.unlink(path(GLib.get_user_data_dir(), 'applications', VIEWER));
      if (before === null) GLib.unlink(defaults);
      else write(defaults, before);
    },
  };
}

async function fill(app: LuftApp, field: string, text: string) {
  app.click(await app.find({role: 'textbox', name: field}));
  type(text);
}

async function encrypt(app: LuftApp, name: string, folder: string, shot: string, shown: string) {
  await changes(app, `right-clicking ${name} opens its menu`, async () => app.click(await app.find({text: name}), Clutter.BUTTON_SECONDARY));
  (await app.settle(() => true)).save(`${shot}-menu-dark`);
  await changes(app, 'Encrypt opens a dialog', async () => app.click(await app.find({role: 'menuitem', name: 'Encrypt…'})));
  await fill(app, 'Password', PASSWORD);
  await fill(app, 'Confirm password', PASSWORD);
  (await app.settle(() => true)).save(`${shot}-password-dark`);
  app.click(await app.find({role: 'button', name: 'Encrypt'}));
  await app.find({role: 'button', name: SAVE_KEY}, SETTLED);
  (await app.settle(() => true)).save(`${shot}-recovery-key-dark`);
  const beside = path(folder, `${shown} recovery key.txt`);
  await answerSave(beside);
  app.click(await app.find({role: 'button', name: SAVE_KEY}));
  await eventually(() => exists(beside), 'Rover saves the recovery key to a file');
  require((await chooserStart()).endsWith('/Documents'), 'saving the recovery key starts in Documents, away from what it opens');
  await app.find({text: BESIDE});
  (await app.settle(() => true)).save(`${shot}-recovery-key-beside-dark`);
  const away = path(GLib.path_get_dirname(folder), 'Keys', `${shown} recovery key.txt`);
  GLib.mkdir_with_parents(GLib.path_get_dirname(away), 0o700);
  await answerSave(away);
  app.click(await app.find({role: 'button', name: SAVE_KEY}));
  await eventually(() => exists(away), 'the recovery key can be saved somewhere else');
  require(read(away).includes('AGE-SECRET-KEY-PQ-'), 'the saved recovery key is an age identity');
  await eventually(async () => (await app.all({text: BESIDE})).length === 0, 'a key saved away from what it opens gets no warning');
  GLib.unlink(beside);
  app.click(await app.find({role: 'button', name: 'Done'}));
}

async function showDialog(app: LuftApp, name: string, [submenu, item]: [string, string], shot: string, then: () => Promise<void> = async () => {}) {
  await changes(app, `right-clicking ${name} opens its menu`, async () => app.click(await app.find({text: name}), Clutter.BUTTON_SECONDARY));
  await changes(app, `${submenu} opens its submenu`, async () => app.click(await app.find({role: 'menuitem', name: submenu})));
  await changes(app, `${item} opens a dialog`, async () => app.click(await app.find({role: 'menuitem', name: item})));
  await then();
  (await app.settle(() => true)).save(shot);
  await changes(app, 'Escape closes the dialog', () => press(Clutter.KEY_Escape));
}

async function showDialogs(app: LuftApp) {
  await showDialog(app, 'Ferry.txt', CHANGE_LOCK, 'rover-change-lock-dark');
  await showDialog(app, 'Ferry.txt', SHARE_ENCRYPTED, 'rover-share-encrypted-dark', async () => {
    await changes(app, 'sharing can lock the copy to someone’s key', async () => app.click(await app.find({role: 'radio', name: 'Their key'})));
  });
  await showDialog(app, 'Ferry.txt', CHANGE_LOCK, 'rover-add-key-dark', async () => {
    await changes(app, 'adding a security key asks for one', async () => app.click(await app.find({role: 'button', name: 'Add security key'})));
  });
  await changes(app, 'Escape closes the other dialog too', () => press(Clutter.KEY_Escape));
  await showRecoveryUnlock(app, 'Ferry.txt');
}

async function showRecoveryUnlock(app: LuftApp, name: string) {
  await changes(app, `Rover selects ${name}`, async () => app.click(await app.find({text: name})));
  await changes(app, `opening ${name} asks how to unlock it`, () => press(Clutter.KEY_Return));
  await changes(app, 'a file can be unlocked with the recovery key too', async () => app.click(await app.find({role: 'radio', name: 'Recovery key'})));
  (await app.settle(() => true)).save('rover-unlock-recovery-dark');
  await changes(app, 'Escape closes the dialog', () => press(Clutter.KEY_Escape));
}

async function unlockWithPassword(app: LuftApp, name: string, shot: string) {
  await changes(app, `Rover selects ${name}`, async () => app.click(await app.find({text: name})));
  await changes(app, `opening ${name} asks how to unlock it`, () => press(Clutter.KEY_Return));
  await fill(app, 'Password', PASSWORD);
  (await app.settle(() => true)).save(shot);
  press(Clutter.KEY_Return);
}

async function showGrid(app: LuftApp) {
  await changes(app, 'Rover shows the folder as a grid', async () => app.click(await app.find({role: 'radio', name: 'Grid'})));
  (await app.settle(() => true)).save('rover-encrypted-file-grid-dark');
  await changes(app, 'Rover goes back to the list', async () => app.click(await app.find({role: 'radio', name: 'List'})));
}

async function checkRenaming(app: LuftApp, folder: string) {
  await changes(app, 'Rover selects the encrypted file', async () => app.click(await app.find({text: 'Ferry.txt'})));
  await changes(app, 'F2 renames it by its own name', () => press(Clutter.KEY_F2));
  press(Clutter.KEY_Control_L, Clutter.KEY_a);
  type('Boat.txt');
  press(Clutter.KEY_Return);
  await eventually(() => exists(path(folder, 'Boat.txt.age')) && !exists(path(folder, 'Ferry.txt.age')), 'renaming an encrypted file keeps it encrypted under the new name');
  write(path(folder, 'Boat.txt'), NOTE);
  await eventually(async () => (await app.all({text: 'Boat.txt'})).length === 2, 'a plain file with the same name shows beside the encrypted one');
  (await app.settle(() => true)).save('rover-encrypted-beside-plain-dark');
}

async function checkFile(app: LuftApp, folder: string, open: Open) {
  const note = path(folder, 'Ferry.txt');
  const locked = `${note}.age`;
  write(note, NOTE);
  const viewer = useViewer(folder);
  try {
    await open(app, folder);
    await encrypt(app, 'Ferry.txt', folder, 'rover-encrypt-file', 'Ferry.txt');
    await eventually(() => exists(locked) && !exists(note), 'encrypting a file replaces it with its .age copy');
    require(!read(locked).includes('Ferry at 7'), 'the encrypted file holds no plaintext');
    await app.find({text: 'Ferry.txt'});
    await app.find({text: 'Plain text'});
    await app.find({role: 'img', name: 'Encrypted'});
    require((await app.all({text: 'Ferry.txt.age'})).length === 0, 'Rover shows an encrypted file by its own name, with its kind and a lock');
    (await app.settle(() => true)).save('rover-encrypted-file-dark');
    await showGrid(app);
    await showDialogs(app);

    await unlockWithPassword(app, 'Ferry.txt', 'rover-unlock-file-dark');
    await eventually(() => exists(viewer.marker), 'opening a locked file hands the app its decrypted copy', SETTLED);
    const plain = read(viewer.marker);
    require(plain.startsWith(`${opened()}/`), `the app gets the copy from memory, under ${opened()}`);
    require(read(plain) === NOTE, 'the copy holds the decrypted text');
    const before = GLib.file_get_contents(locked)[1].length;
    write(plain, EDITED);
    await eventually(() => GLib.file_get_contents(locked)[1].length !== before, 'saving the copy encrypts the file again', SETTLED);

    GLib.unlink(viewer.marker);
    await eventually(() => copies().length === 0 && !exists(plain), 'the decrypted copy goes once the app closes it', SETTLED);

    await unlockWithPassword(app, 'Ferry.txt', 'rover-unlock-file-again-dark');
    await eventually(() => exists(viewer.marker), 'the file opens again', SETTLED);
    require(read(read(viewer.marker)) === EDITED, 'the saved edit is in the encrypted file');
    await lock();
    await eventually(() => copies().length === 0, 'locking the screen takes the decrypted copy away', SETTLED);
    await unlock();
    await checkRenaming(app, folder);
  } finally {
    if (exists(viewer.marker)) GLib.unlink(viewer.marker);
    viewer.restore();
  }
}

async function checkVault(app: LuftApp, folder: string, open: Open) {
  const album = path(folder, 'Album');
  const vault = `${album}.vault`;
  write(path(album, 'Harbor.txt'), PHOTO);
  write(path(album, 'Lisbon', 'Tram.txt'), PHOTO);
  await open(app, folder);
  await encrypt(app, 'Album', folder, 'rover-encrypt-folder', 'Album');
  await eventually(() => exists(path(vault, 'unlock.age')) && !exists(album), 'encrypting a folder turns it into a vault', SETTLED);
  await app.find({text: 'Album'});
  await app.find({role: 'img', name: 'Encrypted'});
  (await app.settle(() => true)).save('rover-locked-vault-dark');

  await unlockWithPassword(app, 'Album', 'rover-unlock-vault-dark');
  await eventually(() => exists(path(album, 'Lisbon', 'Tram.txt')), 'unlocking the vault shows its files at the folder’s own path', SETTLED);
  require(read(path(album, 'Harbor.txt')) === PHOTO, 'the vault holds the folder’s files');
  await open(app, folder);
  await app.find({role: 'img', name: 'Unlocked'});
  (await app.settle(() => true)).save('rover-open-vault-dark');

  await lock();
  await eventually(() => !exists(album), 'locking the screen locks the vault', SETTLED);
  await unlock();
  require(exists(vault), 'the vault stays after it locks');
}

export async function checkEncryption(app: LuftApp, folder: string, open: Open) {
  try {
    await checkFile(app, path(folder, 'Files'), open);
    if (GLib.find_program_in_path('gocryptfs')) await checkVault(app, path(folder, 'Folders'), open);
    else console.log('Kestrel Luft app check: rover vaults skipped without gocryptfs');
  } finally {
    if (exists(folder)) removeTree(folder);
  }
}
