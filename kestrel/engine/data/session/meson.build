sessionconf = configuration_data()
sessionconf.set('bindir', bindir)
sessionconf.set('datadir', datadir)
sessionconf.set('pkgdatadir', pkgdatadir)

configure_file(
  input: 'kestrel.desktop.in',
  output: 'kestrel.desktop',
  configuration: sessionconf,
  install_dir: datadir / 'wayland-sessions',
)

configure_file(
  input: 'kestrel-greeter.in',
  output: 'kestrel-greeter',
  configuration: sessionconf,
  install_dir: bindir,
  install_mode: 'rwxr-xr-x',
)

configure_file(
  input: 'kestrel-session.in',
  output: 'kestrel-session',
  configuration: sessionconf,
  install_dir: bindir,
  install_mode: 'rwxr-xr-x',
)

settingsconf = configuration_data()
settingsconf.set('libexecdir', libexecdir)
configure_file(
  input: 'kestrel-session-manager.service.in',
  output: 'kestrel-session-manager.service',
  configuration: settingsconf,
  install_dir: systemduserunitdir,
)

configure_file(
  input: 'kestrel-settings.service.in',
  output: 'kestrel-settings.service',
  configuration: settingsconf,
  install_dir: systemduserunitdir,
)

configure_file(
  input: 'kestrel-search.service.in',
  output: 'kestrel-search.service',
  configuration: settingsconf,
  install_dir: systemduserunitdir,
)

configure_file(
  input: 'kestrel-portal.service.in',
  output: 'kestrel-portal.service',
  configuration: settingsconf,
  install_dir: systemduserunitdir,
)

configure_file(
  input: 'kestrel-post.service.in',
  output: 'kestrel-post.service',
  configuration: settingsconf,
  install_dir: systemduserunitdir,
)

if not get_option('session_only')
  foreach helper : ['notifications', 'screencast', 'hotplug-sniffer']
    helperconf = configuration_data()
    helperconf.set('libexecdir', libexecdir)
    helperconf.set('pkgdatadir', pkgdatadir)
    helperconf.set('gjs', gjs.full_path())
    configure_file(
      input: 'kestrel-' + helper + '.service.in',
      output: 'kestrel-' + helper + '.service',
      configuration: helperconf,
      install_dir: systemduserunitdir,
    )
  endforeach

endif
configure_file(
  input: 'com.lantharos.Kestrel.Post.service.in',
  output: 'com.lantharos.Kestrel.Post.service',
  configuration: settingsconf,
  install_dir: servicedir,
)

configure_file(
  input: 'com.lantharos.Kestrel.Portal.service.in',
  output: 'com.lantharos.Kestrel.Portal.service',
  configuration: settingsconf,
  install_dir: servicedir,
)

environmentconf = configuration_data()
environmentconf.set('unsafe_environment', luft_environment['unsafe'])
luft_environment_dropin = configure_file(
  input: 'luft-environment.conf.in',
  output: 'luft-environment.conf',
  configuration: environmentconf,
)
foreach prefix : ['kestrel-', 'luft-']
  install_data(luft_environment_dropin, install_dir: systemduserunitdir / prefix + '.service.d', rename: '50-luft-environment.conf')
endforeach

install_data('kestrel-session.target', 'kestrel-setup.target', install_dir: systemduserunitdir)
if not get_option('session_only')
  install_symlink(
    'org.freedesktop.IBus.session.generic.service',
    install_dir: systemduserunitdir / 'graphical-session.target.wants',
    pointing_to: '../org.freedesktop.IBus.session.generic.service',
  )
endif
install_data('kestrel-portals.conf', install_dir: datadir / 'xdg-desktop-portal')
install_data('kestrel-portal.portal', install_dir: datadir / 'xdg-desktop-portal' / 'portals')
if not get_option('session_only')
  install_data('kestrel.portal', install_dir: datadir / 'xdg-desktop-portal' / 'portals')
  install_data('org.freedesktop.impl.portal.desktop.kestrel.service', install_dir: servicedir)
endif
foreach kind : ['scope', 'service']
  install_data('app-' + kind + '-limits.conf', install_dir: systemduserunitdir / 'app-.' + kind + '.d', rename: '50-kestrel-limits.conf')
  install_data('app-session.conf', install_dir: systemduserunitdir / 'app-.' + kind + '.d', rename: '50-kestrel-session.conf')
endforeach
install_data('session-slice.conf', install_dir: systemduserunitdir / 'session.slice.d', rename: '50-kestrel-session.conf')
foreach service : ['dbus-broker', 'pipewire', 'pipewire-pulse', 'wireplumber', 'xdg-desktop-portal']
  install_data('session-service.conf', install_dir: systemduserunitdir / service + '.service.d', rename: '50-kestrel-session.conf')
endforeach
foreach kind : ['service', 'socket']
  install_data('sabine-session.conf', install_dir: systemduserunitdir / 'sabine-runtime@.' + kind + '.d', rename: '50-kestrel-session.conf')
endforeach
install_data('sabine-graphics.conf', install_dir: systemduserunitdir / 'sabine-runtime@.service.d', rename: '50-kestrel-graphics.conf')
install_data('portal-after-setup.conf', install_dir: systemduserunitdir / 'xdg-desktop-portal.service.d', rename: '50-kestrel-setup.conf')
