# Deploy de Ferrotodo dashboard (app.enigma.lat/ferrotodo)

Server: `34.133.161.45` (el de onbardigEnigma / app.enigma.lat)
SSH: `ssh -i ~/.ssh/id_enigma_livekit enigma-livekit@34.133.161.45`

## Arquitectura en el server
- **ferrotodo-front** (PM2): Next standalone en `:3100`, dir `/home/enigma-livekit/ferrotodo-front`
- **ferrotodo-mongo** (Docker): Mongo 7 en `127.0.0.1:27017`, vol `ferrotodo-mongo-data`
- **ferrotodo-minio** (Docker): MinIO en `127.0.0.1:9000` (API) / `9001` (consola), vol `ferrotodo-minio-data`
- **nginx** `app.enigma.lat`:
  - `location /ferrotodo`        → `127.0.0.1:3100`
  - `location /ferrotodo-files/` → `127.0.0.1:9000/` (imágenes MinIO)
  - `location /`                 → `127.0.0.1:3000` (onbardigEnigma, intacto)

## Build + deploy (desde local G:\ferrotodo)
```bash
# 1. Build local (NEXT_PUBLIC_* se hornean acá)
NEXT_PUBLIC_MINIO_PUBLIC_URL="https://app.enigma.lat/ferrotodo-files/productos" npx next build

# 2. Empaquetar standalone (copiar static dentro)
cp -r .next/static .next/standalone/.next/static
cd .next/standalone && tar -czf /tmp/ferrotodo-standalone.tgz . && cd ../..

# 3. Subir y extraer
scp -i ~/.ssh/id_enigma_livekit /tmp/ferrotodo-standalone.tgz enigma-livekit@34.133.161.45:/tmp/
ssh ... "rm -rf ~/ferrotodo-front/* && tar -xzf /tmp/ferrotodo-standalone.tgz -C ~/ferrotodo-front"

# 4. ⚠ BUG TURBOPACK: recrear alias hasheado de mongoose tras CADA build
#    (el chunk pide require('mongoose-<hash>') pero la carpeta se llama 'mongoose')
ssh ... "cd ~/ferrotodo-front/node_modules && \
  HASH=\$(grep -rhoE 'mongoose-[0-9a-f]{8,}' ../.next/server | sort -u | head -1) && \
  ln -sfn mongoose \$HASH"
#    El hash cambia entre builds. Verificar con el grep de arriba.

# 5. Restart
ssh ... "pm2 restart ferrotodo-front"
```

## Seed (desde local, vía túnel SSH — no instala deps en server)
```bash
ssh -i ~/.ssh/id_enigma_livekit -f -N -L 27018:127.0.0.1:27017 -L 9002:127.0.0.1:9000 enigma-livekit@34.133.161.45
MONGODB_URI="mongodb://ferrotodo:ferrotodo123@127.0.0.1:27018/ferrotodo?authSource=admin" \
MINIO_ENDPOINT=127.0.0.1 MINIO_PORT=9002 MINIO_ACCESS_KEY=ferrotodo MINIO_SECRET_KEY=ferrotodo123 MINIO_BUCKET=productos \
NEXT_PUBLIC_MINIO_PUBLIC_URL="https://app.enigma.lat/ferrotodo-files/productos" \
npx tsx scripts/seed.ts
pkill -f "27018:127.0.0.1:27017"   # cerrar túnel
```

## Atajo: `bash scripts/redeploy-front.sh`
Hace build + prep standalone (copia livekit-server-sdk y minio completos, recrea symlinks
hasheados) + scp + extract + restart, todo en uno.

## Notas
- `minio` SÍ se usa en runtime ahora (ruta `/api/upload` sube imágenes de productos).
  Su closure debe copiarse completo al standalone (Turbopack lo tracea parcial).
- `livekit-server-sdk` se usa en runtime (`/api/livekit-token`) — copiar closure también.
- `mongoose` y `minio` necesitan symlink del alias hasheado de Turbopack tras cada build.
- ⚠ Windows EBUSY al buildear: si `next build` falla con `EBUSY rmdir .next/standalone`,
  hay un node zombie reteniendo el dir. Matalo (`Stop-Process -Id <pid> -Force`) y `rm -rf .next`.
- Disco del server al ~98% — vigilar antes de pulls de imágenes nuevas.
