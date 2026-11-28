import Clutter from 'gi://Clutter';

import {NEW_RECOVERY_KEY, RECOVERY_WORD} from '../../fixtures/system/security/recoveryKeys.js';
import type {Point} from '../lib/input/input.js';
import {require, Setup} from './lib/driver.js';

const AT = {
  alongside: [235, 191],
  name: [315, 214],
  password: [315, 361],
  repeat: [315, 434],
} satisfies Record<string, Point>;
const FIELD_BELOW_LABEL = 30;
const PASSPHRASE = 'correct horse battery';

export async function checkForSomeoneElse() {
  const setup = new Setup();
  await setup.open();
  await setup.choose('Continue', 'continuing says Luft isn’t finished yet');
  await setup.choose('Continue', 'continuing asks who the computer is for');
  await setup.pick('Someone else', 'installing for someone else shows where to install');
  await setup.shot('for-someone-else-destination');
  await setup.click(AT.alongside, 'choosing Windows shows how to share its drive');
  await setup.choose('Install Luft', 'installing asks to confirm, without asking about encryption');
  await setup.shot('for-someone-else-confirm');
  await setup.choose('Install', 'confirming starts the install');
  const request = (await setup.requests()).find(asked => asked.target);
  require(request?.forSomeoneElse === true && !request.encryption, 'Luft is installed for someone else, with no keys of whoever installs it');
  await setup.shot('for-someone-else-network');
  await setup.choose('Skip', 'skipping the network page goes straight to copying, without an account');
  await setup.shot('for-someone-else-copying');
  require(!(await setup.calls()).some(call => call.startsWith('installer CreateAccount')), 'no account is made for a computer that’s for someone else');
  await setup.setStage('finished', 1);
  await setup.app.settle(() => true);
  await setup.shot('for-someone-else-installed');
  setup.tap(await setup.app.find({role: 'button', name: 'Restart now'}));
  await setup.called('Reboot', 'Restart now restarts the computer');
  await setup.close();
  await setup.setStage('idle', 0);
}

export async function checkHandedOver() {
  const setup = new Setup();
  await setup.setPhase('handover');
  await setup.setSigningKey('enrolled');
  await setup.open();
  await setup.called('installer LeaveToOwner', 'showing that the computer is ready makes the next start its owner’s');
  await setup.app.waitUntil(async () => (await setup.app.all({role: 'button', name: 'Shut down'})).length === 1, 'setup offers to shut down');
  await setup.app.settle(() => true);
  await setup.shot('handed-over');
  setup.tap(await setup.app.find({role: 'button', name: 'Shut down'}));
  await setup.called('PowerOff', 'Shut down turns the computer off');
  await setup.close();
  await setup.setSigningKey('none');
}

async function typeBelow(setup: Setup, label: string, text: string) {
  const {x, y, width, height} = await setup.app.find({text: label});
  await setup.click([Math.round(x + width / 2), Math.round(y + height + FIELD_BELOW_LABEL / 2)], `the field under ${label} takes focus`);
  await setup.type(text);
}

export async function checkOwner() {
  const setup = new Setup();
  await setup.setPhase('unclaimed');
  await setup.open();
  await setup.shot('owner-welcome');
  await setup.choose('Get started', 'the welcome goes on to language, keyboard and time zone');
  await setup.shot('owner-region');
  await setup.choose('Continue', 'continuing says Luft isn’t finished yet');
  await setup.choose('Continue', 'continuing offers the internet');
  await setup.shot('owner-network');
  await setup.choose('Skip', 'skipping the network page moves on to the account');
  await setup.click(AT.name, 'the name field takes focus');
  await setup.type('Drita Krasniqi');
  await setup.click(AT.password, 'the password field takes focus');
  await setup.type('correct horse');
  await setup.click(AT.repeat, 'the second password field takes focus');
  await setup.type('correct horse');
  await setup.shot('owner-account');
  await setup.choose('Continue', 'the account is kept until the computer is its owner’s');
  await setup.shot('owner-protect');
  require((await setup.app.all({role: 'button', name: 'Don’t encrypt'})).length === 0, 'a drive that’s already encrypted can’t be left unencrypted');
  await setup.choose('Write it down', 'writing the recovery key down shows its words in a dialog');
  await setup.press(Clutter.KEY_Return, 'once the words are written down, the dialog asks for three of them');
  const prefix = RECOVERY_WORD.slice(0, 4);
  await setup.type(`${prefix} ${prefix} ${prefix}`);
  await setup.press(Clutter.KEY_Return, 'the right three words close the dialog');
  await typeBelow(setup, 'Passphrase', PASSPHRASE);
  await typeBelow(setup, 'Type it again', PASSPHRASE);
  await setup.shot('owner-protect-ready');
  setup.tap(await setup.app.find({role: 'button', name: 'Continue'}));
  await setup.called('installer Claim drita Drita Krasniqi', 'continuing makes the computer its owner’s, with a user name from the first name');
  const claimed = (await setup.requests()).at(-1);
  require(claimed?.recoveryKey === NEW_RECOVERY_KEY && claimed.passphrase === PASSPHRASE,
    'the drive gets the recovery key shown and the passphrase chosen in place of its temporary key');
  require(claimed?.hostname === 'drita-laptop' || claimed?.hostname === 'drita-computer', 'the computer is named after its owner');
  await setup.close();
  await setup.setPhase('live');
}
