#!/bin/sh
# Wrapper command for Heroic (Epic Games Store copies) and other launchers that
# support one (Lutris "command prefix", etc.).
#
# The launcher runs:  crosshairx-wrapper.sh [wine | proton waitforexitandrun | umu-run ...] <dir>/CrosshairX.exe [args]
# If that is Crosshair X, start the native Linux build instead. Anything else
# (other tools run through the same wrapper chain) is executed unchanged.
TOOL=$(dirname "$(readlink -f "$0")")

[ $# -gt 0 ] || exit 0

# An outer launcher invocation that carries the wrapper chain itself
# (e.g. `legendary launch ... --wrapper ...`) is not ours to replace.
for a in "$@"; do
  [ "$a" = "--wrapper" ] && exec "$@"
done

GAME_DIR=""
for a in "$@"; do
  case "$a" in
    *.exe|*.EXE) ;;
    *) continue ;;
  esac
  p="$a"
  # Wine-style "Z:\home\..." paths map straight to the Linux filesystem.
  case "$p" in [Zz]:\\*) p=$(printf '%s' "${p#??}" | tr '\\' '/') ;; esac
  d=$(dirname "$p")
  [ -f "$d/resources/app.asar" ] || continue
  b=$(basename "$p" | tr 'A-Z' 'a-z')
  case "$b" in
    crosshairx.exe|crosshair-x.exe|crosshair_x.exe|"crosshair x.exe") GAME_DIR="$d" ;;
    *)
      # Unusual exe name: trust it only for a Heroic game the installer
      # recorded as Crosshair X.
      if [ -n "$HEROIC_APP_NAME" ] && grep -qxF "$HEROIC_APP_NAME" "$TOOL/heroic-apps" 2>/dev/null; then
        GAME_DIR="$d"
      fi ;;
  esac
done

# Not Crosshair X: behave as if this wrapper wasn't there.
[ -n "$GAME_DIR" ] || exec "$@"

# Inside a Flatpak sandbox (Flatpak Heroic) the native build can't run;
# fall back to the original Windows launch rather than failing.
if [ -n "$FLATPAK_ID" ]; then
  echo "crosshairx-wrapper: Flatpak launchers aren't supported; starting the Windows version" >&2
  exec "$@"
fi

# The launcher's own arguments after the exe (for Epic: one-time auth codes,
# user name) are deliberately not forwarded or logged.
exec "$TOOL/crosshairx-linux.sh" --game "$GAME_DIR"
