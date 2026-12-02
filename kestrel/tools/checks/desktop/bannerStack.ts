import Clutter from 'gi://Clutter';
import {Main, MessageTray, NotificationMessage} from 'resource:///com/lantharos/kestrel/kestrel.js';

import {descendants, existing} from '../lib/actors.js';
import {checks} from '../lib/check.js';
import {subscribe} from '../lib/dbus.js';
import {centerOf, moveBy, moveTo, pressButton, releaseButton, rest} from '../lib/input/input.js';
import {clearNotifications, notify} from '../lib/notifications.js';
import {capture} from '../lib/screenshots.js';
import {pause, settled} from '../lib/wait.js';
import {fold} from '../tablet/lib/touch.js';

const {require, eventually} = checks('banner stack');
const DISMISSED = 2;
const IDLE = 1500;
const HOLD = 5000;
const MAX_BANNERS = 4;
const SENDERS = ['Ana', 'Ben', 'Cleo', 'Dino', 'Elif', 'Fran'];

const tray = () => Main.messageTray;
const stack = () => existing('notification-container');

const banners = () => descendants(global.stage).filter((actor): actor is NotificationMessage => actor instanceof NotificationMessage &&
  actor.has_style_class_name('notification-banner') && actor.mapped && tray().stateOf(actor.notification!) !== MessageTray.State.HIDING);

const bannerOf = (title: string) => banners().find(banner => banner.notification!.title === title);

const titles = () => banners().map(banner => banner.notification!.title);

const resting = () => banners().every(banner => tray().stateOf(banner.notification!) === MessageTray.State.SHOWN &&
  !banner.get_transition('height') && !banner.get_transition('translation-x') && !banner.get_transition('translation-y'));

const ids = new Map<string, number>();

async function send(titles: string[]) {
  for (const title of titles) ids.set(title, await notify('Chatter', title, `${title} sent a message.`));
}

function newestNearTheCorner(order: string[]) {
  const towardTop = stack().y_align === Clutter.ActorAlign.START;
  const ys = order.map(title => bannerOf(title)!.get_transformed_position()[1]);
  return ys.every((y, index) => !index || (towardTop ? y < ys[index - 1] : y > ys[index - 1]));
}

function apart() {
  const boxes = banners().map(banner => {
    const [, y] = banner.get_transformed_position();
    return [y, y + banner.get_transformed_size()[1]];
  }).sort((a, b) => a[0] - b[0]);
  return boxes.every((box, index) => !index || box[0] >= boxes[index - 1][1]);
}

function insideWorkArea() {
  const area = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
  return banners().every(banner => {
    const [x, y] = banner.get_transformed_position();
    const [width, height] = banner.get_transformed_size();
    return x >= area.x && y >= area.y && x + width <= area.x + area.width && y + height <= area.y + area.height;
  });
}

async function arrive(count: number, label: string) {
  await eventually(() => banners().length === count && resting(), label);
  await settled();
}

async function checkStacking() {
  await send(SENDERS.slice(0, 1));
  await arrive(1, 'one notification shows one banner');
  await capture('notification-stack-one');

  await send(SENDERS.slice(1, 3));
  await arrive(3, 'three notifications show three banners at once');
  require(newestNearTheCorner(SENDERS.slice(0, 3)), 'the newest sits nearest the corner and pushes older ones away');
  require(apart(), 'banners in the stack never overlap');
  await capture('notification-stack-three');

  await send(SENDERS.slice(3));
  await arrive(MAX_BANNERS, `six notifications show at most ${MAX_BANNERS} banners`);
  require(tray().queuedNotifications.map(notification => notification.title).join() === SENDERS.slice(MAX_BANNERS).join(),
    'the rest wait their turn');
  require(insideWorkArea() && apart(), 'the stack stays inside the work area');
  await capture('notification-stack-six');
}

async function checkHolding() {
  moveTo(centerOf(bannerOf('Ben')!));
  await pause(HOLD);
  require(banners().length === MAX_BANNERS, 'hovering the stack holds every banner');
}

async function checkDismissing(closed: Map<number, number>) {
  await settled();
  const [x, y] = centerOf(bannerOf('Ben')!);
  moveTo([x, y]);
  pressButton();
  for (let step = 1; step <= 10; step++) {
    moveTo([x + step * 20, y]);
    await pause(16);
  }
  releaseButton();
  rest();
  await eventually(() => closed.get(ids.get('Ben')!) === DISMISSED, 'a banner in the middle of the stack can be swiped away');
  await arrive(MAX_BANNERS, 'the next waiting banner takes the free place');
  require(titles().sort().join() === ['Ana', 'Cleo', 'Dino', 'Elif'].join(), 'only the swiped banner leaves');
  require(newestNearTheCorner(['Ana', 'Cleo', 'Dino', 'Elif']) && apart(), 'the rest slide into place');
  await capture('notification-stack-dismissed');
  await eventually(() => titles().join() === 'Fran' && !tray().queuedNotifications.length, 'each banner leaves on its own timer', 15000);
  await pause(HOLD);
  require(bannerOf('Fran'), 'a banner that came while you were away waits for you');
  moveBy(1, 1);
  await eventually(() => !banners().length, 'and leaves once you are back', 8000);
}

async function checkTablet() {
  await fold(true);
  try {
    await settled();
    await send(['Gita', 'Hugo', 'Ines']);
    await arrive(3, 'banners stack in tablet mode too');
    require(newestNearTheCorner(['Gita', 'Hugo', 'Ines']) && apart() && insideWorkArea(), 'the tablet stack keeps its order and fits');
    await capture('notification-stack-tablet');
  } finally {
    clearNotifications();
    await fold(false);
  }
}

export async function run() {
  const closed = new Map<number, number>();
  const unsubscribe = subscribe<[number, number]>({iface: 'org.freedesktop.Notifications', path: '/org/freedesktop/Notifications', member: 'NotificationClosed'},
    (_signal, [id, reason]) => closed.set(id, reason));
  const forced = global.force_animations;
  global.force_animations = true;
  try {
    clearNotifications();
    rest();
    await pause(IDLE);
    await checkStacking();
    await checkHolding();
    await checkDismissing(closed);
    await checkTablet();
  } finally {
    global.force_animations = forced;
    unsubscribe();
    rest();
    clearNotifications();
  }
}
