#!/bin/sh
set -e
# Loads the rule in /etc/apparmor.d/frame-studio. Systems without AppArmor, or with an older one, do not need it.
if [ "$1" = configure ] && [ -d /sys/kernel/security/apparmor ] && command -v apparmor_parser >/dev/null 2>&1; then
  if [ -e /etc/apparmor.d/abi/4.0 ]; then apparmor_parser -r -T -W /etc/apparmor.d/frame-studio || true; fi
fi
exit 0
