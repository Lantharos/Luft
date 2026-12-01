import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {ENROLLMENT_FOLDER} from '../../fixtures/setup/organization.js';
import {call} from '../lib/dbus.js';
import type {Point} from '../lib/input/input.js';
import {require, Setup} from './lib/driver.js';

const AT = {alongside: [235, 191]} satisfies Record<string, Point>;
const STICK_FILE = GLib.build_filenamev([ENROLLMENT_FOLDER, 'luft-enrollment.toml']);

function organization(method: string, parameters: GLib.Variant | null = null) {
  return call('com.lantharos.KestrelChecks', '/com/lantharos/KestrelChecks/Organization', 'com.lantharos.KestrelChecks.Organization', method,
    parameters, null, {connection: Gio.DBus.system});
}

async function toOwner(setup: Setup) {
  await setup.choose('Continue', 'continuing says Luft isn’t finished yet');
  await setup.choose('Continue', 'continuing offers to connect to the internet');
  await setup.choose('Skip', 'skipping the network page asks who the computer is for');
}

async function checkCode() {
  const setup = new Setup();
  await setup.open();
  await toOwner(setup);
  await setup.shot('organization-owner');
  await setup.choose('Join an organization', 'joining an organization asks for its code');
  await setup.type('acme.invalid/k7q4m2');
  await setup.shot('organization-code');
  await setup.choose('Continue', 'a code that leads nowhere says the organization couldn’t be reached');
  await setup.shot('organization-code-unreachable');
  await setup.choose('Cancel', 'cancelling goes back to who the computer is for');
  await setup.close();
}

async function checkStick() {
  await organization('PlugInStick');
  const setup = new Setup();
  await setup.open();
  await toOwner(setup);
  require((await setup.app.all({role: 'button', name: 'Join an organization'})).length === 0,
    'with the organization’s USB stick plugged in, Setup doesn’t ask for a code');
  await setup.pick('Someone else', 'with the organization’s USB stick plugged in, Setup says the computer will join it');
  await setup.app.find({text: 'This computer will join Acme'});
  await setup.app.find({text: 'USB drives can be read but not changed'});
  await setup.shot('organization');
  await setup.choose('Don’t join', 'not joining shows where to install');
  await setup.choose('Back', 'going back from where to install asks who the computer is for again');
  await setup.pick('Someone else', 'once declined, the organization isn’t offered again');
  require((await setup.app.all({text: 'This computer will join Acme'})).length === 0, 'the declined organization stays declined');
  await setup.close();

  const joining = new Setup();
  await joining.open();
  await toOwner(joining);
  await joining.pick('Someone else', 'the organization is offered again in a new Setup');
  await joining.choose('Continue', 'joining shows where to install');
  await joining.click(AT.alongside, 'choosing Windows shows how to share its drive');
  await joining.choose('Install Luft', 'installing asks to confirm');
  await joining.choose('Install', 'confirming starts the install');
  const request = (await joining.requests()).filter(asked => asked.target).at(-1);
  const stickFile = new TextDecoder().decode(GLib.file_get_contents(STICK_FILE)[1]);
  require(request?.organization === stickFile, 'the new system joins with the enrollment file on the stick');
  await joining.close();
  await joining.setStage('idle', 0);
  await organization('UnplugStick');
}

async function checkOwnerSeesOrganization() {
  await organization('SetName', new GLib.Variant('(s)', ['Acme']));
  const setup = new Setup();
  await setup.setPhase('unclaimed');
  await setup.open();
  await setup.app.find({text: 'This computer belongs to Acme and follows its policy.'});
  await setup.shot('organization-owner-welcome');
  await setup.close();
  await setup.setPhase('live');
  await organization('SetName', new GLib.Variant('(s)', ['']));
}

export async function checkOrganization() {
  await checkCode();
  await checkStick();
  await checkOwnerSeesOrganization();
}
