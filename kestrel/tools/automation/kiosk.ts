import {checkKiosk} from '../checks/kiosk/kiosk.js';

export async function run() {
  await checkKiosk();
}
