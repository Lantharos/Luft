import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';

const app = new Gtk.Application({application_id: 'com.lantharos.KestrelChecks.Signage', flags: Gio.ApplicationFlags.NON_UNIQUE});

app.connect('activate', () => {
  const window = new Gtk.ApplicationWindow({application: app, title: 'Signage', child: new Gtk.Label({label: 'Welcome'})});
  let touches = 0;
  const touched = new Gtk.GestureClick();
  touched.connect('released', () => window.set_title(`Signage, touched ${++touches}`));
  window.add_controller(touched);
  window.set_default_size(640, 400);
  window.present();
});

app.run([]);
