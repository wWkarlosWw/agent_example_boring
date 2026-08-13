# Agente de voz por IA — ejemplo reutilizable

Copia auto-contenida del **agente de voz por IA** (asistente de ventas que habla
por micrófono y opera tu sistema de gestión), extraída de un proyecto real.

**Regla de oro del patrón:** el agente **nunca toca la base de datos directo**.
Expone las operaciones de tu negocio como **herramientas (tools)** que el LLM
invoca mediante function-calling; el frontend recibe resultados **visuales** en
tiempo real por un canal de datos, además de voz.

```
┌───────────────────────────────────────────────────────────────┐
│ 1. FRONTEND (Next.js / React)                                 │
│    · Pide token a /api/livekit-token                          │
│    · Conecta por WebRTC a LiveKit + DataChannel (tarjetas)    │
└───────────────┬───────────────────────────────────────────────┘
                │ WebRTC (mic + audio del agente) + JSON
┌───────────────▼───────────────────────────────────────────────┐
│ 2. LIVEKIT (servidor de voz en tiempo real)                   │
│    · Rutea cada room al agente por prefijo del nombre          │
│    · Pipeline: STT (voz→texto) · LLM (decisiones+tools) · TTS  │
└───────────────┬───────────────────────────────────────────────┘
                │ LLM decide llamar una "tool"
┌───────────────▼───────────────────────────────────────────────┐
│ 3. AGENTE PYTHON (livekit-agents) — agent/                    │
│    · Prompt con identidad + reglas de negocio                 │
│    · Un @function_tool() por operación del sistema            │
│    · Cada tool: ① llama tu API HTTP  ② empuja tarjeta al front│
│      ③ devuelve texto que el agente dice en voz               │
└───────────────┬───────────────────────────────────────────────┘
                │ HTTP POST /api/agent { action, params }
┌───────────────▼───────────────────────────────────────────────┐
│ 4. BACKEND (tu aplicación existente) — backend/               │
│    · Endpoint único de "acciones de negocio"                  │
│    · Reusa tus modelos, validaciones y reglas                 │
└───────────────────────────────────────────────────────────────┘
```

---

## Qué incluye

### `agent/` — el worker de voz (Python, LiveKit Agents)
| Archivo | Rol |
|---|---|
| `sales_agent.py` | Clase `SalesAgent`: prompt del sistema + tools (function-calling) |
| `main.py` | Entrypoint del worker: VAD + STT + LLM + TTS (Google/Gemini) + router por prefijo de room |
| `pyproject.toml` | Dependencias: `livekit-agents`, `livekit-plugins-google`, `livekit-plugins-silero` |
| `start.sh` · `stop.sh` · `restart.sh` | Gestión del worker como unidad systemd `agente-voz` |

Cada tool de `sales_agent.py` cumple 3 pasos:
1. **Llama la acción HTTP** → `POST {AGENT_API_URL}` con `{ action, params }`.
2. **Empuja una tarjeta al frontend** vía `publish_data` (data channel).
3. **Devuelve un string** → lo que el LLM dice en voz (tras pasar por TTS).

### `backend/` — el endpoint de acciones (Next.js)
| Archivo | Rol |
|---|---|
| `api/agent/route.ts` | Endpoint único `POST {action, params}` → ejecuta operaciones de negocio. Es el contrato del agente. |
| `api/livekit-token/route.ts` | Emite el JWT para conectar al room (prefijo `LIVEKIT_ROOM_PREFIX`). |
| `lib/mongo.ts` · `lib/api.ts` | Conexión cacheada a Mongo + helpers (`ok/fail/plain/nextNumero/calcularTotales`). |
| `models/*.ts` | Modelos Mongoose: Producto, Cliente, Solicitud, Cotizacion, Pedido. |
| `types.ts` | Enums y DTOs planos (adaptalos a tu dominio). |

### `frontend/` — la UI de voz (React/Next)
| Archivo | Rol |
|---|---|
| `hooks/useVoiceAgent.ts` | Hook de conexión WebRTC: audio del agente + data channel + máquina de estados (listening/thinking/speaking). |
| `components/voz/AgentOrb.tsx` | Orbe animado que refleja el estado y el nivel de audio. |
| `components/voz/HolographicOrb.tsx` | Orbe alternativo (opcional). |
| `components/voz/VoiceControls.tsx` | Controles flotantes (silenciar / terminar). |
| `app/agente/page.tsx` | Página del agente: orbe + feed de tarjetas en vivo. |
| `lib/utils.ts` | `formatMoney` (moneda por `NEXT_PUBLIC_CURRENCY`). |

### `docs/` · `deploy/` · `env.example`
- `docs/MODELO-AGENTICO.md` — la guía completa del patrón (arquitectura, paso a
  paso, agentes de chat/Mastra para PVPs).
- `deploy/deploy.md` + `deploy/redeploy-front.sh` — **referenciales** del server
  de LiveKit usado en el proyecto original (IP/SSH/PM2). Adaptalos a tu infra.
- `env.example` — variables que necesita el sistema.

---

## Catálogo de acciones (el contrato)

`backend/api/agent/route.ts` ↔ `agent/sales_agent.py` (mismo nombre 1:1):

| Dominio | Acciones |
|---|---|
| Productos | `buscar_producto` · `consultar_stock` · `crear_producto` |
| Clientes | `buscar_cliente` · `crear_cliente` |
| Solicitudes | `crear_solicitud` · `listar_solicitudes` |
| Cotizaciones | `generar_cotizacion` · `consultar_cotizacion` · `listar_cotizaciones` |
| Pedidos | `crear_pedido` · `estado_pedido` · `avanzar_pedido` · `pedidos_cliente` · `listar_pedidos` |
| General | `resumen` |

Podes ver la lista viva con `GET /api/agent`.

---

## Cómo levantar el ejemplo

**1) Backend (el agente necesita este endpoint para resolver las tools):**
- Copiá `backend/` a tu proyecto Next (ajustá los imports a tu estructura).
- Necesitás: `next`, `react`, `mongoose`, `livekit-server-sdk` y un MongoDB
  (el `docker-compose.yml` original usa `mongo:7`).

**2) Frontend:**
- Copiá `frontend/` (hook, componentes y página) a tu app.
- Necesitás: `livekit-client`, `framer-motion`, `lucide-react`.

**3) Worker de voz:**
```bash
cd agent
uv sync                          # instala Python 3.12 + deps
./start.sh                       # corre como systemd --user "agente-voz"
journalctl --user -u agente-voz -f   # logs
./stop.sh / ./restart.sh         # detener / reiniciar
```

**4) Probar:** abrí `/agente` en tu app, tocá "Iniciar conversación" y hablá.

---

## Variables de entorno (ver `env.example`)

| Variable | Usada por | Descripción |
|---|---|---|
| `MONGODB_URI` / `MONGODB_DB` | backend | Conexión y nombre de la base |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | backend | Credenciales LiveKit (token) |
| `NEXT_PUBLIC_LIVEKIT_URL` | backend + frontend | URL pública del servidor LiveKit (wss://) |
| `LIVEKIT_ROOM_PREFIX` | backend + agent | Prefijo del room que rutea al agente (default `agent-`) |
| `GEMINI_API_KEY` | agent | LLM + STT + TTS de Google |
| `AGENT_API_URL` | agent | Endpoint de acciones (default `http://localhost:3000/api/agent`) |
| `NEXT_PUBLIC_BASE_PATH` | frontend | basePath de tu app (ej. `/ferrotodo`) |
| `NEXT_PUBLIC_CURRENCY` / `NEXT_PUBLIC_LOCALE` | frontend | Formato de montos |

---

## Cómo portar a TU negocio

1. **Prompt** (`agent/sales_agent.py` → `SALES_AGENT_INSTRUCTIONS`): llená las
   secciones marcadas con `⚠️ ADAPTÁ`: identidad, empresa, catálogo, servicios,
   beneficios y moneda.
2. **Acciones** (`backend/api/agent/route.ts`): agregá/sacá acciones según tu
   dominio; cada una es una función en el map `acciones`.
3. **Tools** (`agent/sales_agent.py`): una `@function_tool()` por acción, con la
   docstring clara (el LLM la lee para saber cuándo invocarla).
4. **Modelos** (`backend/models/*.ts` + `types.ts`): adaptá los schemas a tus
   entidades.
5. **Enums** (`backend/types.ts`): categorías, segmentos, servicios y estados de
   tu negocio.
6. **Prefijos**: mantené `LIVEKIT_ROOM_PREFIX` consistente entre
   `backend/api/livekit-token/route.ts` y `agent/main.py`.

> El patrón es agnóstico del canal: el mismo `backend/api/agent/route.ts` sirve
> para chat por texto (ver `docs/MODELO-AGENTICO.md` §8, Mastra / Vercel AI SDK).

---

## Notas de seguridad

- El endpoint `/api/agent` **no tiene autenticación** en esta copia. Antes de
  exponerlo en producción, agregá validación (sesión/JWT/API key) en `POST`.
- El agente solo puede hacer lo que las tools exponen: no edites `acciones` de
  más sin restringir luego las tools del prompt (ej. `crear_producto` /
  `avanzar_pedido` suelen reservarse a operadores).
