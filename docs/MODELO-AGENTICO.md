# Modelo agentico — Guía de implementación para cualquier software

Guía basada en la implementación real de **Ferra**, la vendedora de voz de Ferrotodo.
Explica la arquitectura, los patrones y el paso a paso para montar un agente de IA
**por voz y por chat** que opere **cualquier sistema de gestión** (ERP, CRM,
inventario, logística, soporte técnico, banca, salud, etc.). Incluye la sección 8
con frameworks de chat (Mastra y alternativas) para montar **PVPs / prototipos**
en días.

> Objetivo del patrón: el agente NO habla con la base de datos directamente.
> Expone las operaciones del negocio como **herramientas (tools)** que el modelo
> de lenguaje invoca mediante function-calling. El frontend recibe resultados
> **visuales** en tiempo real a través de un canal de datos, además de voz o texto.

---

## 1. Concepto general

Un agente por voz es una conversación de **4 capas** que se ven continuamente:

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. FRONTEND (Next.js / React)                                    │
│    - Botón / orbe para iniciar sesión de voz                     │
│    - Pide un token a /api/livekit-token                          │
│    - Conecta por WebRTC a LiveKit                                │
│    - Muestra tarjetas visuales (datos del agente)                │
└───────────────┬─────────────────────────────────────────────────┘
                │ WebRTC (micrófono + audio del agente) + DataChannel (JSON)
┌───────────────▼─────────────────────────────────────────────────┐
│ 2. LIVEKIT (servidor de voz en tiempo real)                     │
│    - Rutea cada room a un agente según el prefijo del nombre     │
│    - Pipeline: STT (voz→texto) · LLM (decisiones+tools) · TTS    │
└───────────────┬─────────────────────────────────────────────────┘
                │ LLM decide llamar una "tool"
┌───────────────▼─────────────────────────────────────────────────┐
│ 3. PYTHON AGENT (livekit-agents)                                 │
│    - Sistema prompt con identidad + reglas de negocio            │
│    - @function_tool() por cada operación del sistema             │
│    - Cada tool: ① llama tu API HTTP  ② empuja tarjeta al front   │
│      ③ devuelve texto que el agente dice en voz                  │
└───────────────┬─────────────────────────────────────────────────┘
                │ HTTP POST /api/agent { action, params }
┌───────────────▼─────────────────────────────────────────────────┐
│ 4. BACKEND (tu aplicación existente)                             │
│    - Endpoint único de "acciones de negocio"                     │
│    - Reusa tus modelos, validaciones, permisos y reglas          │
│    - Nada de lógica duplicada: el agente llama a TU código        │
└─────────────────────────────────────────────────────────────────┘
```

**Regla de oro:** el agente es un **cliente más** de tu backend. Todo lo que
puede hacer un humano desde la UI, el agente debe poder hacerlo llamando tu API.
Así garantizas consistencia de datos, seguridad y mantenibilidad.

---

## 2. Componentes del sistema

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Frontend | Next.js + `livekit-client` | UI de voz, tarjetas visuales, conexión WebRTC |
| Token endpoint | Next.js Route Handler | Emite JWT de acceso a un room de LiveKit |
| Acciones endpoint | Next.js Route Handler | `POST {action, params}` → ejecuta operación de negocio |
| Agente | Python + `livekit-agents` | Prompt, tools de function-calling, voz (STT/LLM/TTS) |
| Router de agentes | Python | Despacha cada room a la clase de agente correcta |
| LiveKit server | infraestructura | WebRTC, rooms, transporte de audio y datos |
| Bases de datos | la que use tu app | Persistencia real (el agente nunca la toca directo) |

---

## 3. Arquitectura de las acciones (el corazón del patrón)

En lugar de crear un endpoint REST por operación (`GET /productos`, `POST /pedidos`…),
se expone **un único endpoint** que recibe `{ action, params }`:

```
POST /api/agent
{
  "action": "generar_cotizacion",
  "params": { "solicitudId": "...", "descuento": 5 }
}
```

**Por qué un único endpoint:**
1. **Mapeo 1:1 con function-tools** del LLM — cada tool del agente llama una acción.
2. **Catálogo auto-documentado** — el listado de acciones ES el contrato del agente
   (puedes exponerlo en un `GET` para introspección).
3. **Validación central** — auth, permisos y logging en un solo lugar.
4. **Fácil de auditar** — el campo `action` te dice qué está haciendo el agente.

### Esquema recomendado

```ts
// Tipo genérico: toda acción recibe params arbitrarios y devuelve JSON.
type Action = (params: Record<string, unknown>) => Promise<unknown>;

const acciones: Record<string, Action> = {
  async buscar_producto(p) { /* ... tu lógica ... */ },
  async crear_cliente(p)   { /* ... tu lógica ... */ },
};

export async function POST(req: NextRequest) {
  await connectDB(); // tu conexión cacheada
  const { action, params } = await req.json();
  const fn = acciones[action];
  if (!fn) return fail(`Acción desconocida: ${action}`);
  return ok({ action, result: await fn(params || {}) });
}
```

### Nombrado de acciones

Sigue el esquema **`verbo_sustantivo`** en inglés (o en el idioma del negocio,
siempre consistente). Usa los mismos nombres que le pones a las tools del agente:

| Dominio | Acciones típicas |
|---|---|
| Búsqueda | `buscar_producto`, `consultar_stock` |
| Clientes | `buscar_cliente`, `crear_cliente`, `listar_clientes` |
| Solicitudes | `crear_solicitud`, `listar_solicitudes` |
| Cotizaciones | `generar_cotizacion`, `consultar_cotizacion` |
| Pedidos | `crear_pedido`, `estado_pedido`, `avanzar_pedido`, `listar_pedidos` |
| General | `resumen` (métricas del dashboard) |

**Convenciones importantes:**
- Devuelve **JSON plano** (sin ObjectIds de Mongo, fechas crudas, etc.) —
  serializa con `JSON.parse(JSON.stringify(doc))` antes de responder.
- Cada acción devuelve solo **los campos que el agente necesita decir o mostrar**.
  No expongas IDs internos sensibles.
- Las acciones de escritura deben ser **transaccionales** en la medida de lo
  posible (ej. `crear_pedido` actualiza cotización + métricas del cliente).

---

## 4. El agente (Python)

### 4.1 Estructura de la clase

```python
from livekit.agents import Agent, function_tool

class MiAgente(Agent):
    def __init__(self, room):
        super().__init__(instructions=SYSTEM_PROMPT)
        self._room = room

    # ── Utilidades ─────────────────────────────
    async def _send(self, payload: dict):
        """Empuja una tarjeta visual al frontend por el data channel."""
        data = json.dumps(payload, ensure_ascii=False, default=str).encode()
        await self._room.local_participant.publish_data(data, reliable=True)

    async def _api(self, action: str, params: dict):
        """Llama tu backend (bloqueante → ejecutado en un hilo)."""
        return await asyncio.to_thread(_call_api, action, params)

    # ── Tool de ejemplo ────────────────────────
    @function_tool()
    async def buscar_producto(self, consulta: str) -> str:
        """Busca productos por nombre, código o marca."""
        items = await self._api("buscar_producto", {"query": consulta})
        if not items:
            return "No encontré resultados. ¿Lo busco de otra forma?"
        await self._send({"type": "productos", "items": items})  # tarjeta visual
        return f"Encontré {len(items)} opciones. La principal es {items[0]['nombre']}."
```

### 4.2 El contrato de cada tool

Cada `@function_tool()` debe cumplir **3 pasos**:

1. **Llamar la acción HTTP** (`self._api`) — aquí ocurre toda la lógica real.
2. **Empujar una tarjeta al frontend** (`self._send`) con datos estructurados
   para que la UI los muestre (lista de productos, total de una cotización…).
3. **Devolver un string** — es lo que el LLM usa como respuesta de la tool y
   lo que el agente **dice en voz** (tras pasar por TTS).

> La docstring de la tool es CRÍTICA: el LLM la lee para saber cuándo y cómo
> invocar la función. Escribe qué hace, qué parámetros espera y ejemplos.

### 4.3 El prompt del sistema (instrucciones)

El prompt define **identidad + tono + reglas de negocio + catálogo/conocimiento**.
Buenas prácticas observadas en el ejemplo real:

```
1. IDENTIDAD     → nombre, empresa, rol, idioma y tono ("tratás de usted").
2. QUÉ PODÉS     → lista tus tools agrupadas por módulo del sistema.
3. CÓMO CONVERSÁS → flujo: saludar → UNA pregunta a la vez → confirmar antes de escribir.
4. REGLAS DURAS  → "si no encuentras el cliente, NO inventes; pedí los datos y crealo de verdad".
5. CONOCIMIENTO  → contexto de la empresa (productos, precios, promos, políticas).
6. NÚMEROS/VOZ   → cómo leer montos en voz ("quinientos bolivianos", no "Bs 500").
7. MANEJO DE ERROR → si una tool falla, decirlo con naturalidad y reintentar una vez.
```

### 4.4 Router multi-agente

Si ya tienes otros agentes, despacha por **prefijo del nombre del room**:

```python
async def entrypoint(ctx: JobContext):
    if ctx.room.name.startswith("ferrotodo-"):
        await ctx.connect(agent=FerrotodoAgent(ctx.room))
    elif ctx.room.name.startswith("soporte-"):
        await ctx.connect(agent=SoporteAgent(ctx.room))
```

El frontend ya construye el room con ese prefijo (ver §6.1), así el router
decide qué agente atiende cada conversación.

---

## 5. Emisión de token de voz (LiveKit)

Endpoint que entrega el JWT para conectarse al room. Implementación Next.js:

```ts
import { AccessToken } from 'livekit-server-sdk';

export async function POST(req: NextRequest) {
  const { userId } = await req.json();
  const roomName = `miprefijo-${userId}-${Date.now()}`;
  const at = new AccessToken(API_KEY, API_SECRET, { identity: userId, ttl: '20m' });
  at.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true });
  const token = await at.toJwt();
  return NextResponse.json({
    token,
    url: process.env.NEXT_PUBLIC_LIVEKIT_URL, // ws:// o wss:// host
    roomName,
  });
}
```

Variables requeridas:

```
LIVEKIT_API_KEY             # clave pública
LIVEKIT_API_SECRET          # secreto
NEXT_PUBLIC_LIVEKIT_URL     # wss://<host-livekit>   (expuesta al navegador)
```

> En producción el token se emite contra un **usuario real** (sesión, JWT propio),
> con TTL corto. El `roomName` debe incluir un identificador para el router.

---

## 6. Frontend (cliente)

### 6.1 Hook de conexión (`livekit-client`)

```ts
const { token, url } = await fetch('/api/livekit-token', { method: 'POST', ... });

const room = new Room({ adaptiveStream: true, dynacast: true });

// ① Audio del agente → reproducirlo
room.on(RoomEvent.TrackSubscribed, (track) => {
  if (track.kind === Track.Kind.Audio) {
    const el = track.attach();
    el.autoplay = true;
    document.body.appendChild(el);
    el.play();
  }
});

// ② Tarjetas visuales → data channel
room.on(RoomEvent.DataReceived, (payload) => {
  const data = JSON.parse(new TextDecoder().decode(payload));
  if (data.type === 'productos') pushCard({ kind: 'productos', payload: data });
});

// ③ Estado del agente (listening/thinking/speaking) → atributos del participante
room.on(RoomEvent.ParticipantAttributesChanged, (attrs) => {
  const s = attrs['lk.agent.state'];
  if (s === 'listening') setState('listening');
  else if (s === 'thinking') setState('processing');
  else if (s === 'speaking') setState('speaking');
});

await room.connect(url, token);
await room.localParticipant.setMicrophoneEnabled(true);
```

### 6.2 Estados de la UI

Mantén una máquina de estados simple y refleja en la UI cada fase:

| Estado | Significado | Origen |
|---|---|---|
| `connecting` | Obteniendo token + conectando | local |
| `listening` | Agente escucha (micro abierto) | atributo `lk.agent.state` |
| `processing` | Agente pensando / llamando tools | atributo `lk.agent.state` |
| `speaking` | Agente hablando (audio remoto activo) | atributo `lk.agent.state` + `TrackSubscribed` |
| `complete` | Sesión finalizada | local |

### 6.3 Tarjetas visuales

El data channel transporta JSON con `{ type, ...datos }`. La UI hace un `switch`
por `type` y renderiza el card correspondiente:

```ts
// Tipos del ejemplo real
type ResultKind =
  | 'productos'        // lista con nombre, marca, precio, stock
  | 'cotizacion'       // número + total
  | 'solicitud_creada' // número + estado
  | 'pedido_creado'    // número + total
  | 'pedido_estado'    // número + estado + fecha estimada
  | 'mensaje';         // texto libre
```

---

## 7. Paso a paso para aplicar a OTRO software

### Fase 0 — Inventario del dominio
- Lista las **entidades** (productos, clientes, pedidos…) y sus **operaciones**.
- Marca cuáles debe poder ejecutar el agente por voz. Prioriza consultas
  primero (leer), luego escrituras (crear/actualizar) con confirmación verbal.

### Fase 1 — Backend de acciones
1. Crea `src/app/api/agent/route.ts` (o su equivalente en tu framework).
2. Implementa **una acción por operación** del inventario.
3. Cada acción: valida params → ejecuta tu lógica existente → devuelve JSON plano.
4. Agrega `GET` que liste las acciones (introspección).
5. **Testea con `curl`** cada acción antes de tocar el agente.

### Fase 2 — Token endpoint
1. Crea `/api/livekit-token`.
2. Genera el JWT con TTL corto y nombre de room con tu prefijo.

### Fase 3 — Agente Python
1. Instala `livekit-agents` y el proveedor de LLM/TTS/STT que uses
   (puedes seguir la guía oficial de LiveKit Agents para configurarlos).
2. Crea tu clase `Agente(Agent)` con:
   - `instructions`: identidad, tono, reglas duras, conocimiento del negocio.
   - Un `@function_tool()` por acción del backend (mismo nombre).
3. Regístrate en el **router** con el prefijo de tu room.
4. Ejecuta el agente: `python -m agent` (o `python main.py`).

### Fase 4 — Frontend
1. Clona `useFerrotodoVoice` → adapta tipos, URLs y estilos.
2. Conecta el room, reproduce el audio del agente, escucha el data channel.
3. Renderiza las tarjetas con tus componentes.
4. Botón de inicio + controles (mutear / colgar / reiniciar).

### Fase 5 — Despliegue
1. **Backend/frontend** en producción (con `NEXT_PUBLIC_LIVEKIT_URL` correcta).
2. **Agente Python** en un proceso persistente (PM2, systemd, Docker, `livekit-cli agent start`).
3. **LiveKit** hosteado (LiveKit Cloud) o self-hosted.
4. Verifica: el agente debe poder consumir `https://tu-dominio/api/agent`
   (configura `FERROTODO_API` → tu URL real).

### 7.6 Arranque local de este repo (worker `agent/`)

Este repo incluye el worker que faltaba para ejecutar el modelo en local:

```
agent/
├── ferrotodo_agent.py   # la clase FerrotodoAgent (prompt + tools) — ya existía
├── main.py              # worker: entrypoint + pipeline de voz (VAD/STT/LLM/TTS)
├── pyproject.toml       # deps: livekit-agents, plugins-google, plugins-silero
└── start.sh|stop.sh|restart.sh   # gestión del worker (systemd --user)
```

**1) Backend (necesario para que el agente resuelva las tools):**
```bash
npm run dev            # http://localhost:3000/ferrotodo
```

**2) Instalar deps del agente (una sola vez):**
```bash
cd agent
uv sync               # instala Python 3.12 (managed) + livekit-agents 1.6.x
```

**3) Levantar el worker de voz:**
```bash
cd agent
./start.sh            # corre como unidad systemd --user "ferrotodo-agent"
journalctl --user -u ferrotodo-agent -f   # logs (verás "registered worker ... livekit.cloud")
./stop.sh / ./restart.sh                  # detener / reiniciar
```

Variables que lee (`../.env.local`): `LIVEKIT_URL`, `LIVEKIT_API_KEY`,
`LIVEKIT_API_SECRET`, `GEMINI_API_KEY`, y `FERROTODO_API` (default
`http://localhost:3000/ferrotodo/api/agent` — apunta a tu dashboard local).

**4) Probar:** abre `http://localhost:3000/ferrotodo/agente`, toca "Iniciar
conversación" y hablá con Ferra. Cada tool empuja su tarjeta al feed y el
backend `/api/agent` recibe las llamadas.

> ⚠️ Notas:
> - `livekit-agents` v1.6 usa CLI por subcomandos: `python main.py start` (no `python main.py`).
> - El worker pre-forkea procesos: al correrlo bajo un supervisor (systemd/PM2/tmux)
>   para que no dependa de tu terminal.

---

## 8. Agentes de chat (texto) y frameworks para PVPs / prototipos

El patrón del agente por voz es 100% reutilizable para **chat por texto**, y de
hecho es el camino más rápido para validar un **PVP (proof of value / prueba de
valor)** antes de invertir en voz. La diferencia es solo la capa de transporte:
en vez de WebRTC + STT/TTS, usas un endpoint de chat HTTP/streaming. El backend
de acciones (`/api/agent`) **no cambia**.

### 8.1 Voz vs. chat: cómo decidir

| Criterio | Chat (texto) | Voz (LiveKit) |
|---|---|---|
| Velocidad de desarrollo | **Minutos** (1 endpoint + 1 UI) | Días (agente Python, token, WebRTC) |
| Costo de infraestructura | Solo LLM | LLM + STT + TTS + LiveKit |
| Ideal para | **PVPs**, validación de flujo, soporte, dashboards | Atención telefónica, manos ocupadas, call center |
| Barrera de entrada | Nula para el usuario | Necesita micrófono y permiso de audio |
| Evidencia visual | Tarjetas en el mismo chat | Data channel (tarjetas en paralelo) |

> **Estrategia recomendada:** haz el **PVP en chat primero** (valida el flujo de
> tools y las reglas de negocio), y cuando el negocio apruebe, el mismo backend
> alimenta la versión de voz.

### 8.2 Comparativa de frameworks para agentes de chat

| Framework | Lenguaje | Enfoque | Cuándo usarlo | Para PVP |
|---|---|---|---|---|
| **Mastra** | TypeScript | Framework all-in-one (agentes, workflows, memoria, RAG, evals, Studio, MCP) | Proyectos TS que quieren tooling integrado desde el día 1 | ⭐ Excelente |
| **Vercel AI SDK** | TypeScript | Capa de streaming UI + llamadas LLM (sin orquestación pesada) | Frontend React/Next que hace chat directamente | ⭐ Excelente |
| **LangChain / LangGraph** | Python (JS secundario) | Ecosistema maduro, graph-state para flujos complejos | Equipos Python-first, casos complejos | Bueno |
| **PydanticAI** | Python | Tipado con Pydantic, minimalista, de OpenAI/anthropic-compatible | Equipos Python que quieren menos boilerplate que LangChain | Bueno |
| **CrewAI** | Python | Multi-agente (roles, tareas, equipos) | Simular un "equipo" de agentes colaborando | Bueno |
| **OpenAI Agents SDK** | Python | Mínimo, handoffs entre agentes, MCP | Prototipos rápidos si ya usas OpenAI | Bueno |
| **Microsoft Agent Framework** | C#/Python | Empresa, integración Azure AI Foundry, PII y guardrails | Stack Microsoft (Azure OpenAI, .NET) | Regular |
| **LiveKit text agents** | Python | Agente de chat en el mismo ecosistema LiveKit | Quieres subir de chat a voz sin cambiar de stack | Bueno |

### 8.3 Mastra en profundidad (recomendado para PVPs en TypeScript)

**Qué es:** framework open-source (Apache 2.0) de TypeScript para construir
agentes con *tools, workflows, memoria, RAG, MCP, evals y observabilidad*
integrados. Creado por los fundadores de Gatsby; usado en producción por Replit,
PayPal, Sanity, Brex, SoftBank y Marsh McLennan. Alcanzó v1.0 estable en 2026.

**Qué resuelve para un PVP:**
- **Agentes con tools tipadas** (Zod): defines la tool y el tipo se valida solo.
- **Mastra Studio** (`localhost:4111`): depura el agente, pruebas manuales y
  seguimiento de cada llamada de tool sin montar ningún dashboard.
- **Memoria** (working memory + semantic recall): el agente recuerda el contexto
  entre sesiones sin que escribas la capa de embeddings a mano.
- **Workflows durables**: pasos con `.then()/.branch()/.parallel()` y
  aprobación humana en medio del flujo.
- **Evals como tests**: miden regresión del prompt en CI antes de mergear.
- **Despliegue trivial**: `createServer(mastra)` genera un REST API listo para
  consumir desde el frontend, o se embebe en Next.js/Express/Hono.

**Quickstart:**
```bash
npm create mastra@latest        # wizard interactivo (eliges agentes, workflows, RAG…)
npm run dev                     # Mastra Studio en http://localhost:4111
```

**Agente mínimo con tool:**
```ts
import { Agent, tool } from '@mastra/core';
import { z } from 'zod';

const buscarProducto = tool({
  id: 'buscar_producto',
  description: 'Busca productos por nombre, código o marca.',
  inputSchema: z.object({ consulta: z.string() }),
  execute: async ({ context: { consulta } }) => {
    const res = await fetch(`${process.env.BACKEND}/api/agent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'buscar_producto', params: { query: consulta } }),
    });
    return (await res.json()).data.result;
  },
});

export const agenteVentas = new Agent({
  name: 'asesor',
  instructions: 'Sos Ferra…', // mismo prompt de identidad y reglas que la versión de voz
  model: { provider: 'OPEN_AI', name: 'gpt-4o' },
  tools: { buscarProducto },
});
```

> Fíjate que la tool llama **al mismo `/api/agent`** del patrón de voz: el
> backend de acciones es agnóstico del canal (chat o voz).

### 8.4 Ejemplo: chat con Mastra + Next.js en un PVP

```
Frontend (React/Next)
   │  POST /api/chat  { mensaje, threadId }   (o el route generado por createServer)
   ▼
Mastra Agent
   ├─ memoria del thread
   ├─ decide llamar tool(s)   →  POST /api/agent { action, params }   ← TU BACKEND
   └─ responde texto          →  streaming al chat (Vercel AI SDK useChat)
   ▼
Frontend: renderiza texto + tarjetas { type } que llegan en el stream
```

En Next.js puedes integrar el agente directamente en un Route Handler y usar
el `useChat` del Vercel AI SDK en el cliente para el streaming:

```ts
// app/api/chat/route.ts  (Next.js)
import { createMastra } from '@mastra/core';
import { agenteVentas } from '@/agents/ventas';

export async function POST(req: Request) {
  const { messages } = await req.json();
  const stream = agenteVentas.stream({ messages });
  return new Response(stream.toDataStreamResponse()); // streaming SSE
}
```

### 8.5 Cómo usar estos frameworks para PVPs

1. **Semana 0 — chat de consola:** crea el agente (Mastra o el que elijas) con
   2-3 tools de consulta (buscar, estado). Correlo en la terminal o en Studio.
   *Objetivo: validar que el LLM invoca bien tus acciones.*
2. **Semana 0 — UI mínima:** pantalla de chat + tarjetas `{ type }` (como en
   §6.3). *Objetivo: que el stakeholder "toque" el PVP.*
3. **Semana 1 — reglas duras:** agrega    las confirmaciones verbales (§9.5) y
   las tools de escritura (crear cliente, generar cotización).
4. **Semana 2 — metrics:** agrega evals (Mastra) o registros para mostrar tasa
   de éxito de tools. *Esto es lo que convence al negocio.*
5. **Si aprueba:** agrega la capa de voz (LiveKit) sobre el mismo `/api/agent`.

**Estrategia PVP en 3 entregas:** ① chat que consulta → ② chat que escribe con
confirmación → ③ voz. Cada entrega muestra valor real sin reescribir el backend.

### 8.6 Checklist específico para PVPs de chat

- [ ] Backend de acciones listo y testado con `curl` (reutiliza el mismo)
- [ ] Framework elegido según stack del equipo (TS→Mastra/AI SDK, Python→PydanticAI/LangGraph)
- [ ] 2-3 tools de consulta funcionando primero (buscar, estado, resumen)
- [ ] UI de chat con streaming y tarjetas `{ type }`
- [ ] Reglas duras y confirmaciones en el prompt (nada de escribir sin validar)
- [ ] Evals/registros que demuestren % de éxito de tools
- [ ] Sesión de demo con stakeholder grabando el PVP

---

## 9. Patrones y buenas prácticas (extractos del código real)

### 9.1 El agente nunca toca la BD directamente
`ferrotodo_agent.py` llama a la API del dashboard; la lógica de negocio
(números correlativos, totales, reglas de envío gratis, métricas de cliente)
vive **una sola vez**, en el backend.

### 9.2 Una tool = una acción = un card
Si la tool empuja datos al frontend, define un **tipo de card** dedicado.
El usuario ve la evidencia visual de lo que el agente hizo.

### 9.3 Resolver entidades por nombre, no por ID
El LLM habla en lenguaje natural ("el taladro", "Constructora Andina").
Tools como `_resolver_cliente` convierten nombres → IDs internos:

```python
async def _resolver_cliente(self, cliente: str) -> Optional[str]:
    """Devuelve el id del cliente: si ya es ObjectId lo usa, si es nombre lo busca."""
    if re.fullmatch(r"[0-9a-fA-F]{24}", cliente):
        return cliente
    res = await self._api("buscar_cliente", {"query": cliente})
    if isinstance(res, list) and res:
        return str(res[0].get("id"))
    return None
```

### 9.4 Confirmación explícita antes de acciones destructivas
El prompt instruye: *"Antes de crear un pedido, confirmá en voz el total y el
método de entrega"*. Nunca dejes que el LLM escriba sin validar con el usuario.

### 9.5 Reglas duras en el prompt, no solo en código
"Si `buscar_cliente` no encuentra al cliente, pedí los datos y LLAMÁ
`crear_cliente` de verdad" — este tipo de regla reduce las alucinaciones del
agente (no "inventa" que registró a alguien).

### 9.6 Manejo de errores del agente
- Cada tool valida la respuesta de la API y devuelve un mensaje **hablable**
  ("No pude consultar el catálogo ahora. ¿Reintentamos?").
- Nunca expongas stack traces al usuario.
- En el hook, traduce errores de red a mensajes amigables (revisa
  `/signal connection|websocket/` para mensajes de conexión).

### 9.7 Conexión cacheada a BD
En Next.js, cachea la conexión en `globalThis` para no abrir cientos de
conexiones con cada invocación serverless/hot-reload.

### 9.8 Multi-tenancy por prefijo de room
`ferrotodo-${userId}-${timestamp}` permite que **un solo** despliegue de
livekit-agents atienda varios agentes distintos (router por prefijo).

---

## 10. Diagrama de secuencia de una conversación completa

```
Usuario: "¿Cuánto cuesta la varilla corrugada de 12?"
  │
  ▼  [micrófono → STT] → "busco varilla corrugada 12mm"
LLM → decide tool buscar_producto("varilla corrugada 12")
  │
  ▼  Python tool → HTTP POST /api/agent {action:"buscar_producto", params:{query:"varilla corrugada 12"}}
Backend → Mongo → JSON plano → devuelve 3 productos
  │
  ├─→ publish_data → {type:"productos", items:[...]}  →  FRONTEND renderiza tarjeta
  └─→ devuelve texto: "Encontré 3 opciones. La varilla de 12mm cuesta 78,5 bolivianos…"
  │
  ▼  [TTS] → el usuario ESCUCHA la respuesta
Usuario: "Registra una solicitud de 10 varillas para Constructora Andina"
  │
  ▼  LLM → tools encadenadas:
  1. buscar_cliente("Constructora Andina")        → id_cliente
  2. crear_solicitud(cliente=id, producto=..., cantidad=10)
  3. (opcional) generar_cotizacion(solicitud_id)
  │
  ▼  Cada tool empuja su card (solicitud_creada, cotizacion) + dice su resumen
```

---

## 11. Checklist de implementación

- [ ] Inventario de entidades y operaciones que ejecutará el agente
- [ ] Endpoint único `/api/agent` con una acción por operación
- [ ] Cada acción testada con `curl` (JSON plano, sin leak de campos)
- [ ] Endpoint `/api/livekit-token` con TTL corto y prefijo de room
- [ ] Prompt del agente: identidad + tono + reglas duras + conocimiento
- [ ] Una `@function_tool()` por acción, con docstrings claras
- [ ] Router multi-agente por prefijo de room
- [ ] Hook de frontend: audio del agente + data channel + estados
- [ ] Tarjetas visuales por cada tipo de dato que empuje el agente
- [ ] Confirmación verbal antes de acciones de escritura
- [ ] Manejo de errores en tools (texto hablable) y en el hook (red)
- [ ] Conexión a BD cacheada (serverless)
- [ ] Despliegue: backend, agente Python (proceso persistente), LiveKit
- [ ] Prueba end-to-end real con voz

---

## 12. Referencia de archivos en este repo

| Archivo | Rol |
|---|---|
| `agent/ferrotodo_agent.py` | Clase `FerrotodoAgent` + prompt + tools |
| `agent/main.py` | Worker LiveKit Agents: entrypoint + pipeline de voz (STT/LLM/TTS) |
| `agent/pyproject.toml` | Dependencias del agente (uv) |
| `agent/start.sh` · `stop.sh` · `restart.sh` | Gestión del worker (systemd --user) |
| `src/app/api/agent/route.ts` | Endpoint de acciones de negocio |
| `src/app/api/livekit-token/route.ts` | Emisión de JWT de voz |
| `src/hooks/useFerrotodoVoice.ts` | Hook de conexión del frontend |
| `src/app/agente/page.tsx` | Página del agente (UI + tarjetas) |
| `src/components/voz/*` | Orbe animado y controles de voz |
| `src/lib/api.ts` | Helpers `ok/fail/plain/nextNumero/calcularTotales` |
| `src/lib/mongo.ts` | Conexión cacheada a MongoDB |
