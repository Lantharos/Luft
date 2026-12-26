# shellcheck shell=bash

resolve_fido_metadata() {
  mkdir -p "$cache/fido-metadata"
  curl -fsSL --retry 5 -o "$cache/fido-metadata/blob.jwt" https://get.luft.computer/fido/blob.jwt
  sha256sum "$cache/fido-metadata/blob.jwt" | cut -d' ' -f1
}

resolve_cef() {
  cut -d' ' -f1 "$image/parts/cef.lock"
}

resolve_store() {
  if [[ -n "${LUFT_STORE+set}" ]]; then
    printf '%s' "$LUFT_STORE"
    return
  fi
  podman run "${retries[@]}" --quiet --rm --security-opt label=disable --volume "$image/parts/store:/store:ro" \
    "$BUN_IMAGE" /store/releases.ts resolve "$(sabine_tag)"
}

store_entries() {
  tr ' ' '\n' <<<"$store" | sed '/^$/d'
}

store_replaces() {
  store_entries | awk -F= 'NF == 3 {print $3}'
}

store_versions() {
  store_entries | cut -d= -f1,2 | paste -sd,
}

resolve_base() {
  local base="${LUFT_BASE:-quay.io/fedora/fedora-bootc:$FEDORA}" digest
  if [[ "$base" == *@sha256:* ]]; then
    echo "$base"
    return
  fi
  digest="$(skopeo inspect --retry-times 3 --format '{{.Digest}}' "docker://$base")"
  echo "${base%:*}@$digest"
}

sabine_tag() {
  sed -n 's|^sabine = { git = "https://github.com/Lantharos/Sabine", tag = "\([^"]*\)" }$|\1|p' "$luft/Cargo.toml"
}

pull_base() {
  podman image exists "$base" || podman pull "${retries[@]}" --quiet "$base" >/dev/null
}

base_version() {
  pull_base
  podman run --rm --network none "$base" rpm -q --qf '%{VERSION}-%{RELEASE}' "$1"
}

resolve_upstream() {
  if [[ -n "${LUFT_UPSTREAM:-}" ]]; then
    echo "$LUFT_UPSTREAM"
    return
  fi
  pull_base
  local name version repo ibus="" portal="" virgl="" usbmuxd="" qemu="" rclone="" gcc="" nvidia="" rpmfusion=()
  for repo in "nonfree-fedora-$FEDORA" "nonfree-fedora-updates-released-$FEDORA"; do
    rpmfusion+=(--repofrompath="$repo,https://mirrors.rpmfusion.org" --setopt="$repo.baseurl="
      --setopt="$repo.metalink=https://mirrors.rpmfusion.org/metalink?repo=$repo&arch=$(uname -m)")
  done
  while IFS='=' read -r name version; do
    case "$name" in
      ibus) ibus="$version" ;;
      xdg-desktop-portal) portal="$version" ;;
      virglrenderer) virgl="$version" ;;
      libusbmuxd) usbmuxd="$version" ;;
      qemu) qemu="$version" ;;
      rclone) rclone="$version" ;;
      gcc) gcc="$version" ;;
      akmod-nvidia) nvidia="${version%-*}" ;;
    esac
  done < <(podman run --rm "$base" dnf repoquery --quiet --latest-limit 1 --arch "$(uname -m)" \
    "${rpmfusion[@]}" --qf '%{NAME}=%{VERSION}-%{RELEASE}\n' \
    ibus xdg-desktop-portal virglrenderer libusbmuxd qemu rclone gcc akmod-nvidia)
  [[ -n "$ibus" && -n "$portal" && -n "$virgl" && -n "$usbmuxd" && -n "$qemu" && -n "$rclone" && -n "$gcc" && -n "$nvidia" ]] || {
    echo "Failed to resolve upstream versions (ibus=$ibus portal=$portal virgl=$virgl usbmuxd=$usbmuxd qemu=$qemu rclone=$rclone gcc=$gcc nvidia=$nvidia)" >&2
    return 1
  }
  echo "IBUS=$ibus PORTAL=$portal VIRGL=$virgl USBMUXD=$usbmuxd QEMU=$qemu RCLONE=$rclone GCC=$gcc NVIDIA=$nvidia"
}

upstream_versions() {
  tr ' ' '\n' <<<"$upstream" | grep -E "^($1)=" | paste -sd ' '
}

resolve_rebuilds() {
  [[ " $* " == *" upstream "* || " $* " == *" rclone "* || " $* " == *" nvidia "* ]] || return 0
  upstream="$(resolve_upstream)"
}

bootc_version() {
  { base_version bootc; echo; echo "$bootc_minimum"; } | sort -V | tail -1
}
