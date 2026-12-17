project('kestrel', 'c',
  version: '51.0',
  meson_version: '>= 1.3.0',
  license: 'GPL-2.0-or-later',
)

split_version = meson.project_version().split('.')

# We depend on a specific version of the libmutter API. The mutter variants of
# the Cogl and Clutter libraries also use this API version.
# The API version is increased each development cycle,
# starting with 0 in 3.23.x
mutter_api_version = '51'

clutter_pc = 'mutter-clutter-' + mutter_api_version
mtk_pc = 'mutter-mtk-' + mutter_api_version
libmutter_pc = 'libmutter-' + mutter_api_version

gio_req = '>= 2.86.0'
gjs_req = '>= 1.87.1'
gtk_req = '>= 4.0'
mutter_req = '>= 51.0'
polkit_req = '>= 0.100'
schemas_req = '>= 50.alpha'
systemd_req = '>= 246'
pipewire_req = '>= 0.3.49'
gstreamer_req = '>= 1.24'
pango_req = '>= 1.46.0'
harfbuzz_req = '>= 13.0.0'
json_glib_req = '>= 1.6'
rsvg_req = '>= 2.46'
glycin_req = '>= 2.0'

nm_req = '>= 1.24'
pulse_req = '>= 15.0'
secret_req = '>= 0.18'

fs = import('fs')
gnome = import('gnome')

luft_environment = {}
foreach list, folder : {'allowed': 'src/environment', 'development': 'src/environment', 'unsafe': '../../packages/identity'}
  luft_environment += {list: ' '.join(fs.read(folder / list + '.list').split())}
endforeach
luft_environment_cflags = []
foreach list, names : luft_environment
  luft_environment_cflags += '-DLUFT_@0@_ENVIRONMENT="@1@"'.format(list.to_upper(), names)
endforeach

prefix = get_option('prefix')

bindir = join_paths(prefix, get_option('bindir'))
datadir = join_paths(prefix, get_option('datadir'))
libdir = join_paths(prefix, get_option('libdir'))
libexecdir = join_paths(prefix, get_option('libexecdir'))

pkgdatadir = join_paths(datadir, meson.project_name())
pkglibdir = join_paths(libdir, meson.project_name())

ifacedir = join_paths(datadir, 'dbus-1', 'interfaces')
localedir = join_paths(datadir, 'locale')
schemadir = join_paths(datadir, 'glib-2.0', 'schemas')
servicedir = join_paths(datadir, 'dbus-1', 'services')

keybindings_dep = dependency('gnome-keybindings', required: false)
if keybindings_dep.found()
  keysdir = keybindings_dep.get_variable('keysdir', pkgconfig_define: ['datadir', datadir])
else
  keysdir = join_paths(datadir, 'gnome-control-center', 'keybindings')
endif

systemd_dep = dependency('systemd', version: systemd_req)
systemduserunitdir = systemd_dep.get_variable('systemduserunitdir',
  pkgconfig_define: ['prefix', prefix])
systemunitdir = systemd_dep.get_variable('systemdsystemunitdir',
  pkgconfig_define: ['prefix', prefix])

if get_option('session_only')
  cc = meson.get_compiler('c')
  json_glib_dep = dependency('json-glib-1.0')
  subdir('data')
  subdir('src/environment')
  subdir('src/authenticate')
  subdir_done()
endif

atk_bridge_dep = dependency('atk-bridge-2.0')
cairo_dep = dependency('cairo')
gdk_pixbuf_dep = dependency('gdk-pixbuf-2.0')
gi_dep = dependency('girepository-2.0', version: gio_req)
gio_dep = dependency('gio-2.0', version: gio_req)
gio_unix_dep = dependency('gio-unix-2.0', version: gio_req)
gjs_dep = dependency('gjs-1.0', version: gjs_req)
gtk_dep = dependency('gtk4', version: gtk_req)
icu_dep = dependency('icu-i18n')
libxml_dep = dependency('libxml-2.0')
clutter_dep = dependency(clutter_pc, version: mutter_req)
mtk_dep = dependency(mtk_pc, version: mutter_req)
mutter_dep = dependency(libmutter_pc, version: mutter_req)
polkit_dep = dependency('polkit-agent-1', version: polkit_req)
schemas_dep = dependency('gsettings-desktop-schemas', version: schemas_req)
pango_dep = dependency('pango', version: pango_req)
pangofc_dep = dependency('pangofc', version: pango_req)
fontconfig_dep = dependency('fontconfig')
harfbuzz_dep = dependency('harfbuzz', version: harfbuzz_req)
harfbuzz_raster_dep = dependency('harfbuzz-raster', version: harfbuzz_req)
json_glib_dep = dependency('json-glib-1.0', version: json_glib_req)
rsvg_dep = dependency('librsvg-2.0', version: rsvg_req)
dependency('glycin-2', version: glycin_req)
xkbregistry_dep = dependency('xkbregistry')

have_fonts = mutter_dep.get_variable('have_fonts') == 'true'
have_xwayland = mutter_dep.get_variable('have_xwayland') == 'true'
if have_xwayland
  x11_dep = dependency('x11')
endif

if not have_fonts
  error('Shell requires mutter to be built with fonts rendering support')
endif

pulse_deps = [
  dependency('libpulse', version: pulse_req),
  dependency('libpulse-mainloop-glib', version: pulse_req),
]

nm_deps = [
  dependency('libnm', version: nm_req),
  dependency('libsecret-1', version: secret_req),
]

libpipewire_dep = dependency('libpipewire-0.3', version: pipewire_req)
gstreamer_dep = dependency('gstreamer-1.0', version: gstreamer_req)

libsystemd_dep = dependency('libsystemd', version: systemd_req)
mutter_typelibdir = mutter_dep.get_variable('typelibdir')
gjs = find_program('gjs')

cc = meson.get_compiler('c')

m_dep = cc.find_library('m', required: false)

cdata = configuration_data()
cdata.set_quoted('GETTEXT_PACKAGE', meson.project_name())
cdata.set_quoted('VERSION', meson.project_version())

cdata.set('HAVE_XWAYLAND', have_xwayland)

cdata.set('HAVE_SYS_RESOURCE_H', cc.has_header('sys/resource.h'))
cdata.set('HAVE_EXE_INTROSPECTION',
  cc.has_header('elf.h') and
  cc.has_header('link.h') and
  cc.has_define('__GLIBC__', prefix: '#include <link.h>')
)
polkit_has_autocleanup = cc.compiles(
'''
  #define POLKIT_AGENT_I_KNOW_API_IS_SUBJECT_TO_CHANGE
  #include <polkitagent/polkitagent.h>
  void main(void) { g_autoptr(PolkitAgentListener) agent = NULL; }
''',
  dependencies: polkit_dep)
cdata.set('HAVE_POLKIT_AUTOCLEANUP', polkit_has_autocleanup)

buildtype = get_option('buildtype')
if buildtype != 'plain'
  gs_c_args = [
    '-fno-omit-frame-pointer',
    '-mno-omit-leaf-frame-pointer',
    '-fno-strict-aliasing',
    '-Wpointer-arith',
    '-Wmissing-declarations',
    '-Wimplicit-function-declaration',
    '-Wformat=2',
    '-Wformat-nonliteral',
    '-Wformat-security',
    '-Wstrict-prototypes',
    '-Wmissing-prototypes',
    '-Wnested-externs',
    '-Wold-style-definition',
    '-Wundef',
    '-Wunused',
    '-Wcast-align',
    '-Wmissing-noreturn',
    '-Wmissing-format-attribute',
    '-Wmissing-include-dirs',
    '-Wlogical-op',
    '-Wignored-qualifiers',
    '-Werror=redundant-decls',
    '-Werror=implicit',
    '-Werror=nonnull',
    '-Werror=init-self',
    '-Werror=main',
    '-Werror=missing-braces',
    '-Werror=sequence-point',
    '-Werror=return-type',
    '-Werror=trigraphs',
    '-Werror=array-bounds',
    '-Werror=write-strings',
    '-Werror=address',
    '-Werror=int-to-pointer-cast',
    '-Werror=pointer-to-int-cast',
    '-Werror=empty-body',
    '-Werror=write-strings',
  ]


  if get_option('debug')
    gs_c_args += [
      '-DG_ENABLE_DEBUG',
    ]
  else
    gs_c_args += [
      '-DG_DISABLE_ASSERT',
      '-DG_DISABLE_CAST_CHECKS',
    ]
  endif

  supported_gs_c_args = cc.get_supported_arguments(gs_c_args)
  add_project_arguments(supported_gs_c_args, language: 'c')
endif

config_h = configure_file(
  input: 'config.h.meson',
  output: 'config.h',
  configuration: cdata
)

conf_inc = include_directories('.')

subdir('data')
subdir('ui')
subdir('src')

gnome.post_install(glib_compile_schemas: true)

summary_options = {
  'have_xwayland': have_xwayland,
}

summary_build = {
  'buildtype': get_option('buildtype'),
  'debug': get_option('debug'),
}

summary_dirs = {
  'prefix': get_option('prefix'),
  'bindir': get_option('bindir'),
  'libdir': get_option('libdir'),
  'libexecdir': get_option('libexecdir'),
  'datadir': get_option('datadir'),
  'sysconfdir': get_option('sysconfdir'),
}

summary(summary_dirs, section: 'Directories')
summary(summary_build, section: 'Build Configuration')
summary(summary_options, section: 'Build Options')
