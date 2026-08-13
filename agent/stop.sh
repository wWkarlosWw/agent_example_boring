#!/usr/bin/env bash
# Detiene el worker de voz.
set -uo pipefail

systemctl --user stop agente-voz 2>/dev/null && echo "Worker detenido." || echo "No estaba corriendo."
