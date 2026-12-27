#!/usr/bin/env bash
set -euo pipefail

driver="$1"
source "$(dirname "$0")/rpmfusion.sh"

use_rpmfusion
dnf install -y --setopt=install_weak_deps=False --setopt=tsflags=nodocs "$driver"/rpms/*.rpm libva-nvidia-driver
forget_rpmfusion
dnf remove -y --setopt=protected_packages= grubby 'grub2-*' os-prober
dnf check --dependencies
rm /usr/share/applications/nvidia-settings.desktop /etc/xdg/autostart/nvidia-settings-user.desktop
dnf clean all
cp -a "$driver/stage/." /

printf 'kargs = ["rd.driver.blacklist=nouveau,nova_core", "modprobe.blacklist=nouveau,nova_core", "nvidia-drm.modeset=1"]\n' |
  install -Dm644 /dev/stdin /usr/lib/bootc/kargs.d/20-nvidia.toml
sed -i 's/^IMAGE_ID=.*/IMAGE_ID=luft-nvidia/' /usr/lib/os-release
rm -rf /run/dnf /var/log/dnf5.log* /var/lib/dnf /var/cache/ldconfig /var/cache/libdnf5 /etc/kernel/cmdline
