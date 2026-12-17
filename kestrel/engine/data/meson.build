if not get_option('session_only')
  theme_deps = []

  subdir('dbus-interfaces')
  subdir('theme')

  data_resources = [
    {'name': 'dbus-interfaces'},
    {'name': 'icons'},
    {'name': 'osk-layouts'},
    {'name': 'theme', 'deps': theme_deps}
  ]

endif
install_subdir('sounds/luft', install_dir: datadir / 'sounds')
subdir('fonts')
subdir('dconf')
if not get_option('session_only')
  data_resources_targets = []
  foreach resource : data_resources
    name = resource.get('name')
    deps = resource.get('deps', [])

    data_resources_targets += gnome.compile_resources(
      'kestrel-' + name,
      'kestrel-@0@.gresource.xml'.format(name),
      source_dir: name,
      dependencies: deps,
      gresource_bundle: true,
      install: true,
      install_dir: pkgdatadir
    )
  endforeach

endif
fs.copyfile('characters.json', install: true, install_dir: pkgdatadir)
foreach icon : ['computer', 'phone', 'send', 'server', 'terminal', 'web']
  fs.copyfile('post' / icon + '.svg', 'post-' + icon + '.svg', install: true, install_dir: pkgdatadir)
endforeach

cldr = '/usr/share/unicode/cldr/common'
if not fs.is_dir(cldr / 'annotations')
  error('Emoji search needs the emoji names. On Fedora: sudo dnf install cldr-emoji-annotation')
endif
custom_target('emoji-annotations',
  input: files('../../tools/unicode/annotationData.ts', 'emoji.json', 'characters.json'),
  output: 'emoji-annotations',
  depfile: 'emoji-annotations.d',
  command: [find_program('bun'), '@INPUT0@', cldr, '@INPUT1@', '@INPUT2@', '@OUTPUT@', '@DEPFILE@'],
  install: true,
  install_dir: pkgdatadir,
)

if not get_option('session_only')
  cursor_theme_resource = gnome.compile_resources(
    'kestrel-cursor-theme',
    'kestrel-cursor-theme.gresource.xml',
    source_dir: 'cursor-theme')

endif
keybinding_files = [
  '50-kestrel-accessibility.xml',
  '50-kestrel-hardware.xml',
  '50-kestrel-launchers.xml',
  '50-kestrel-screenshots.xml',
  '50-kestrel-sound-media.xml',
  '50-kestrel-system.xml',
  '50-kestrel-tiling.xml',
]

install_data(keybinding_files, install_dir: keysdir)


schemaconf = configuration_data()
schemaconf.set('GETTEXT_PACKAGE', meson.project_name())
configure_file(
  input: 'com.lantharos.kestrel.gschema.xml.in',
  output: 'com.lantharos.kestrel.gschema.xml',
  configuration: schemaconf,
  install_dir: schemadir
)
foreach name : ['copilot-key', 'desktop', 'diagnostics', 'dictation', 'drives', 'glass', 'housekeeping', 'media-keys', 'night-light', 'pen', 'post', 'power', 'sounds', 'touchscreen', 'widgets']
  configure_file(
    input: 'com.lantharos.kestrel.@0@.gschema.xml'.format(name),
    output: 'com.lantharos.kestrel.@0@.gschema.xml'.format(name),
    copy: true,
    install_dir: schemadir,
  )
endforeach
if not get_option('session_only')
  install_data('00_com.lantharos.kestrel.gschema.override', install_dir: schemadir)

endif
unitconf = configuration_data()
unitconf.set('bindir', bindir)
unitconf.set('libexecdir', libexecdir)
unitconf.set('schemadir', schemadir)
unitconf.set('unsafe_environment', luft_environment['unsafe'])
foreach unit : ['kestrel.service', 'kestrel-setup.service']
  configure_file(
    input: unit + '.in',
    output: unit,
    configuration: unitconf,
    install_dir: systemduserunitdir
  )
endforeach
subdir('session')
subdir('system')
