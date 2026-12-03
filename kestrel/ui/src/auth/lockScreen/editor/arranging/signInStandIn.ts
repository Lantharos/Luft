import AccountsService from 'gi://AccountsService';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { t } from '../../../../shared/i18n/index.js';
import { Avatar } from '../../../../shared/widgets/userWidget.js';

const AVATAR_SIZE = 76;

/** The unlock prompt as it looks, to move around in the editor; it takes no input. */
export function signInStandIn(): St.BoxLayout {
  const user = AccountsService.UserManager.get_default().get_user(GLib.get_user_name());
  const standIn = new St.BoxLayout({ name: 'kestrel-lock-sign-in', style_class: 'kestrel-auth', orientation: Clutter.Orientation.VERTICAL, reactive: true });
  standIn.add_child(new St.Bin({ style_class: 'kestrel-auth-avatar-well', x_align: Clutter.ActorAlign.START, child: new Avatar(user, { styleClass: 'kestrel-auth-avatar', iconSize: AVATAR_SIZE }) }));
  const name = new St.Label({ style_class: 'kestrel-auth-name' });
  const showName = () => (name.text = user.get_real_name() || user.get_user_name() || '');
  user.connectObject('notify::is-loaded', showName, 'changed', showName, name);
  showName();
  standIn.add_child(name);
  const field = new St.Bin({ style_class: 'kestrel-auth-field', x_align: Clutter.ActorAlign.START });
  field.child = new St.Label({ style_class: 'kestrel-lock-sign-in-hint', text: t('auth-prompt-password'), y_align: Clutter.ActorAlign.CENTER });
  standIn.add_child(field);
  return standIn;
}

export function alignStandIn(standIn: St.BoxLayout, align: Clutter.ActorAlign): void {
  for (const part of standIn.get_children()) part.x_align = align;
}
