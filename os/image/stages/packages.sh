#!/usr/bin/env bash
set -euo pipefail

image="$(cd "$(dirname "$0")/.." && pwd)"
needed="$1"
source "$image/stages/rpmfusion.sh"

mapfile -t locales < <(sed -n "s/.*posix: '\([^']*\)'.*/\1/p" "$image/locales.ts")
((${#locales[@]} > 0))
mapfile -t languages < <(printf '%s\n' "${locales[@]%%_*}" | sort -u)
mapfile -t runtime < <(cat "$image/packages/runtime.txt" "$image/packages/fonts.txt" "$needed" | sort -u)
dnf install -y --setopt=install_weak_deps=False --setopt=tsflags=nodocs \
  --repofrompath=luft-qemu,/run/luft/qemu --setopt=luft-qemu.priority=1 --setopt=luft-qemu.gpgcheck=0 \
  "${runtime[@]}" "${languages[@]/#/glibc-langpack-}"

use_rpmfusion
mapfile -t codecs <"$image/packages/codecs.txt"
dnf install -y --setopt=install_weak_deps=False --setopt=tsflags=nodocs --allowerasing "${codecs[@]}"
forget_rpmfusion

mapfile -t unwanted < <(cat "$image/packages/replaced.txt" "$image/packages/unused.txt")
mapfile -t removed < <(rpm -qa --qf '%{NAME}\n' "${unwanted[@]}")
((${#removed[@]} == 0)) || dnf remove -y --setopt=protected_packages= "${removed[@]}"
dnf autoremove -y
dnf check --dependencies
dnf clean all
for locale in "${locales[@]}"; do
  [[ "$(LC_ALL="$locale" locale charmap)" == UTF-8 ]] || { echo "Missing locale $locale" >&2; exit 1; }
done

leave_out_documentation() {
  find /usr/share/man /usr/share/info -not -type d -delete
  find /usr/share/man -mindepth 1 -type d -empty -not -path '/usr/share/man/man*' -delete
  find /usr/share/doc -not -type d -not -path '/usr/share/doc/bootc/*' \
    -not -iregex '.*/\(copying\|copyright\|licen[cs]e\|notice\)[^/]*' -delete
  find /usr/share/doc -type d -empty -not -path '/usr/share/doc/bootc/*' -delete
}

leave_out_unused_data() {
  rm -f /usr/share/ibus/dicts/emoji-*.dict /usr/share/locale/*/gutenprint_*.po
  rm -rf /usr/lib/sysimage/rpm-ostree-base-db /usr/share/rpm-ostree /usr/libexec/bootc-base-imagectl \
    /usr/share/icons/Adwaita/cursors
}

leave_out_qemu_extras() {
  rm /usr/share/applications/qemu.desktop /usr/bin/qemu-system-i386
  rm -f /usr/share/systemtap/tapset/qemu*.stp
}

leave_out_arm_firmware() {
  local firmware=/usr/lib/firmware
  rm -rf "$firmware"/{amlogic,amphion,arm,cnm,dpaa2,meson,powervr} "$firmware"/s5p-mfc* \
    "$firmware"/nvidia/{gk20a,gm20b,gp10b,tegra*}
}

leave_out_documentation
leave_out_unused_data
leave_out_qemu_extras
leave_out_arm_firmware
