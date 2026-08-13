#!/usr/bin/env bash
# Levanta el worker de voz como unidad systemd (user).
set -euo pipefail
cd "$(dirname "$0")"

export PATH="$HOME/.local/bin:$PATH"

if ! command -v systemctl >/dev/null || ! systemctl --user is-system-running >/dev/null 2>&1; then
  echo "systemd --user no disponible. Ejecuta manualmente:"
  echo "  cd $(pwd) && ./.venv/bin/python main.py start"
  exit 1
fi

systemctl --user reset-failed agente-voz 2>/dev/null || true
systemd-run --user --unit=agente-voz \
  --working-directory="$(pwd)" \
  "$(pwd)/.venv/bin/python" main.py start

echo "Worker lanzado. Ver con: journalctl --user -u agente-voz -f"
