#!/usr/bin/env bash
# Redeploy del front Ferrotodo al server de Enigma.
# Uso:  bash scripts/redeploy-front.sh
set -e

ROOT="G:/ferrotodo"
SA="$ROOT/.next/standalone"
SSH="ssh -i $HOME/.ssh/id_enigma_livekit enigma-livekit@34.133.161.45"
KEY="$HOME/.ssh/id_enigma_livekit"

echo "▶ 1/6 build"
cd "$ROOT"
NEXT_PUBLIC_MINIO_PUBLIC_URL="https://app.enigma.lat/ferrotodo-files/productos" \
NEXT_PUBLIC_LIVEKIT_URL="wss://voice.enigma.lat" \
npx next build >/dev/null

echo "▶ 2/6 static"
rm -rf "$SA/.next/static" && cp -r "$ROOT/.next/static" "$SA/.next/static"

echo "▶ 3/6 deps runtime (livekit-server-sdk + minio, fix tracing Turbopack)"
# livekit-server-sdk + closure
for p in livekit-server-sdk camelcase-keys jose camelcase map-obj quick-lru type-fest; do
  [ -d "$ROOT/node_modules/$p" ] && cp -rf "$ROOT/node_modules/$p" "$SA/node_modules/" || true
done
mkdir -p "$SA/node_modules/@livekit" "$SA/node_modules/@bufbuild"
cp -rf "$ROOT/node_modules/@livekit/protocol" "$SA/node_modules/@livekit/"
cp -rf "$ROOT/node_modules/@bufbuild/protobuf" "$SA/node_modules/@bufbuild/"
# minio: closure completo vía install temporal
rm -rf "$SA/node_modules/minio" "$SA/node_modules/fast-xml-parser"
TMP=$(mktemp -d)
( cd "$TMP" && npm init -y >/dev/null 2>&1 && npm install minio@8.0.2 --omit=dev --no-audit --no-fund >/dev/null 2>&1 )
cp -rf "$TMP/node_modules/"* "$SA/node_modules/"
rm -rf "$TMP"
# symlinks de los alias hasheados de Turbopack
( cd "$SA/node_modules" && \
  H1=$(grep -rhoE 'mongoose-[0-9a-f]{8,}' ../.next/server | sort -u | head -1) && ln -sfn mongoose "$H1" && \
  H2=$(grep -rhoE 'minio-[0-9a-f]{8,}' ../.next/server | sort -u | head -1) && ln -sfn minio "$H2" )

echo "▶ 4/6 verificación de módulos"
( cd "$SA" && node -e "require('minio');require('livekit-server-sdk');require('mongoose');console.log('  ok')" )

echo "▶ 5/6 empaquetar + subir"
( cd "$SA" && tar -czhf /tmp/ferrotodo-standalone.tgz . )
scp -i "$KEY" /tmp/ferrotodo-standalone.tgz enigma-livekit@34.133.161.45:/tmp/ >/dev/null

echo "▶ 6/6 extraer + symlinks + restart"
$SSH 'bash -s' <<'REMOTE'
cd /home/enigma-livekit/ferrotodo-front
rm -rf .next node_modules server.js package.json
tar -xzf /tmp/ferrotodo-standalone.tgz -C /home/enigma-livekit/ferrotodo-front
cd node_modules
ln -sfn mongoose mongoose-8b99e611e7552af3
ln -sfn minio minio-776b4c6dd59d32c5
cd ..
pm2 restart ferrotodo-front --update-env >/dev/null
sleep 4
curl -s -o /dev/null -w "  /agente HTTP %{http_code}\n" http://127.0.0.1:3100/ferrotodo/agente
rm -f /tmp/ferrotodo-standalone.tgz
REMOTE
echo "✅ redeploy completo"
