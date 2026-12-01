src_builddir = meson.current_build_dir()

service_data = configuration_data()
service_data.set('libexecdir', libexecdir)

introspection_common = {
  'install_gir': false,
  'install_typelib': true,
  'install_dir_typelib': pkglibdir,
  'fatal_warnings': get_option('werror'),
}

install_rpath = ':'.join([mutter_dep.get_variable('libdir'), mutter_typelibdir, pkglibdir])

subdir('hotplug-sniffer')
subdir('st')
subdir('authenticate')
subdir('wallpaper')
subdir('sound/decoder')
subdir('environment')
subdir('app-start')

typelib_cflags = [
  '-DMUTTER_TYPELIB_DIR="@0@"'.format(mutter_typelibdir),
  '-DSHELL_TYPELIB_DIR="@0@"'.format(pkglibdir),
]

kestrel_cflags = [
  '-DCLUTTER_ENABLE_EXPERIMENTAL_API',
  '-DCOGL_ENABLE_EXPERIMENTAL_API',
  '-DVERSION="@0@"'.format(meson.project_version()),
  '-DLOCALEDIR="@0@"'.format(localedir),
  '-DDATADIR="@0@"'.format(datadir),
  '-DKESTREL_BINDIR="@0@"'.format(bindir),
  '-DKESTREL_LIBEXECDIR="@0@"'.format(libexecdir),
  '-DKESTREL_HOST_CPU="@0@"'.format(host_machine.cpu()),
  '-DKESTREL_DATADIR="@0@"'.format(pkgdatadir),
  '-DKESTREL_PKGLIBDIR="@0@"'.format(pkglibdir)
] + luft_environment_cflags

kestrel_deps = [
  gio_unix_dep,
  libxml_dep,
  atk_bridge_dep,
  gdk_pixbuf_dep,
  gjs_dep,
  icu_dep,
  mtk_dep,
  clutter_dep,
  gi_dep,
  polkit_dep,
  libsystemd_dep,
  libpipewire_dep,
  gstreamer_dep,
  pango_dep,
  pangofc_dep,
  fontconfig_dep,
  nm_deps,
  pulse_deps,
]

if have_xwayland
  kestrel_deps += x11_dep
endif

libshell_public_headers = [
  'shell-app.h',
  'shell-app-system.h',
  'shell-blur-effect.h',
  'shell-desktop-filter-effect.h',
  'shell-camera-monitor.h',
  'shell-edge-drag-gesture.h',
  'shell-fonts.h',
  'shell-glass-icon.h',
  'shell-glyph-renderer.h',
  'shell-global.h',
  'shell-modifier-chord.h',
  'shell-action-modes.h',
  'shell-mount-operation.h',
  'shell-network-agent.h',
  'shell-sandbox.h',
  'shell-screenshot.h',
  'shell-spring-transition.h',
  'shell-systemd.h',
  'shell-texture-file.h',
  'shell-time-change-source.h',
  'shell-util.h',
  'shell-window-tracker.h',
  'shell-wm.h',
  'shell-xkb-info.h',
  'mixer/shell-mixer.h',
  'mixer/shell-mixer-device.h',
  'mixer/shell-mixer-stream.h',
  'sound/shell-audio-monitor.h',
  'sound/shell-key-sounds.h',
  'sound/shell-sound-mix.h',
  'sound/shell-sound-player.h',
]

libshell_private_headers = [
  'environment/environment.h',
  'environment/shell-launch-environment.h',
  'shell-desktop-filter-picture.h',
  'shell-app-private.h',
  'shell-app-scope-private.h',
  'shell-development-private.h',
  'shell-app-cache-private.h',
  'shell-app-system-private.h',
  'shell-global-private.h',
  'shell-wm-private.h',
  'mixer/shell-mixer-private.h',
  'sound/shell-sound-private.h',
]

libshell_sources = [
  'kestrel-plugin.c',
  'shell-app.c',
  'shell-app-scope.c',
  'shell-app-system.c',
  'shell-blur-effect.c',
  'shell-blur-flutes.c',
  'shell-blur-outline.c',
  'shell-blur-rina.c',
  'shell-desktop-filter-effect.c',
  'shell-development.c',
  'shell-backdrop.c',
  'shell-backdrop-behind.c',
  'shell-backdrop-spread.c',
  'shell-camera-monitor.c',
  'shell-edge-drag-gesture.c',
  'shell-fonts.c',
  'shell-glass-icon.c',
  'shell-glyph-renderer.c',
  'shell-global.c',
  'shell-modifier-chord.c',
  'shell-mount-operation.c',
  'shell-network-agent.c',
  'shell-polkit-authentication-agent.c',
  'shell-polkit-authentication-agent.h',
  'shell-sandbox.c',
  'shell-screenshot.c',
  'shell-spring-transition.c',
  'shell-systemd.c',
  'shell-texture-file.c',
  'shell-time-change-source.c',
  'shell-util.c',
  'shell-window-tracker.c',
  'shell-wm.c',
  'shell-xkb-info.c',
  'mixer/shell-mixer.c',
  'mixer/shell-mixer-card.c',
  'mixer/shell-mixer-device.c',
  'mixer/shell-mixer-devices.c',
  'mixer/shell-mixer-headset.c',
  'mixer/shell-mixer-players.c',
  'mixer/shell-mixer-server.c',
  'mixer/shell-mixer-stream.c',
  'sound/decoder/shell-sound-isolated.c',
  'sound/shell-audio-monitor.c',
  'sound/shell-key-sounds.c',
  'sound/shell-sound-decode.c',
  'sound/shell-sound-mix.c',
  'sound/shell-sound-output.c',
  'sound/shell-sound-player.c',
  'sound/shell-sound-stream.c',
  'sound/shell-sound-strikes.c',
  'sound/shell-sound-theme.c',
]

libshell_private_sources = [
  'environment/environment.c',
  'environment/shell-launch-environment.c',
  'shell-desktop-filter-picture.c',
  'shell-app-cache.c',
]

libshell_enums = gnome.mkenums_simple('shell-enum-types',
  sources: libshell_public_headers
)

libshell_gir_sources = [
  libshell_enums,
  libshell_public_headers,
  libshell_sources
]

libshell_no_gir_sources = [
  js_resources,
  libshell_private_headers,
  libshell_private_sources
]

dbus_generated = gnome.gdbus_codegen('switcheroo-control',
  '../data/dbus-interfaces/net.hadess.SwitcherooControl.xml',
  namespace: 'Shell'
)

libshell_no_gir_sources += dbus_generated

libshell = library('shell-' + mutter_api_version,
  sources: libshell_gir_sources + libshell_no_gir_sources,
  dependencies: kestrel_deps + [libst_dep, mutter_dep, xkbregistry_dep, m_dep, cairo_dep, fontconfig_dep, harfbuzz_dep, harfbuzz_raster_dep],
  include_directories: [conf_inc],
  c_args: kestrel_cflags,
  build_rpath: mutter_typelibdir,
  install_rpath: install_rpath,
  install_dir: pkglibdir,
  install: true
)

libshell_dep = declare_dependency(
  link_with: libshell,
  dependencies: [libst_dep, mutter_dep],
)

libshell_gir_includes = [
  'Clutter-@0@'.format(mutter_api_version),
  'Meta-@0@'.format(mutter_api_version),
  'GioUnix-2.0',
  'PolkitAgent-1.0',
  'GdkPixbuf-2.0',
  'NM-1.0',
  libst_gir[0]
]

libshell_gir = gnome.generate_gir(libshell,
  sources: libshell_gir_sources,
  nsversion: mutter_api_version,
  namespace: 'Shell',
  includes: libshell_gir_includes,
  extra_args: ['--quiet'],
  kwargs: introspection_common,
)

executable('kestrel', 'main.c',
  c_args: kestrel_cflags + typelib_cflags,
  dependencies: kestrel_deps + [libshell_dep, libst_dep, mutter_dep],
  include_directories: [conf_inc],
  build_rpath: mutter_typelibdir,
  install_rpath: install_rpath,
  install: true
)
