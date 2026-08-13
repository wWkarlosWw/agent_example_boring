"""Worker de voz de ejemplo (LiveKit Agents).

Ejecuta el agente de ventas: se conecta como worker a tu LiveKit (Cloud o local),
arma el pipeline de voz (VAD + STT + LLM + TTS con Google/Gemini) y arranca
SalesAgent sobre el room.

Uso:
    cd agent
    uv sync
    uv run python main.py

Variables de entorno (se cargan desde el .env local de tu proyecto):
    LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET   conexión a LiveKit
    GEMINI_API_KEY                                     LLM + STT + TTS (Google)
    LIVEKIT_ROOM_PREFIX                                prefijo del room que rutea
        (default: "agent-" — debe coincidir con el roomName de /api/livekit-token)
    AGENT_API_URL                                      backend de acciones de negocio
        (default: http://localhost:3000/api/agent)
"""

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env.local")
load_dotenv(ROOT / "agent" / ".env", override=False)

os.environ.setdefault(
    "AGENT_API_URL",
    os.environ.get("AGENT_API_URL", "http://localhost:3000/api/agent"),
)

ROOM_PREFIX = os.environ.get("LIVEKIT_ROOM_PREFIX", "agent-")

import logging  # noqa: E402

from livekit.agents import AgentSession, JobContext, WorkerOptions, cli  # noqa: E402
from livekit.plugins import google, silero  # noqa: E402

from sales_agent import SalesAgent  # noqa: E402

logger = logging.getLogger("sales-worker")


async def entrypoint(ctx: JobContext) -> None:
    logger.info("Room conectado: %s", ctx.room.name)

    # Rutea cada room al agente según el prefijo del nombre del room
    # (debe coincidir con el roomName generado por /api/livekit-token).
    if not ctx.room.name.startswith(ROOM_PREFIX):
        logger.info("Room no ruteado a este agente (prefijo %s)", ROOM_PREFIX)
        return

    await ctx.connect()

    session = AgentSession(
        vad=silero.VAD.load(),
        stt=google.STT(),
        llm=google.LLM(),
        tts=google.TTS(),
    )

    await session.start(agent=SalesAgent(ctx.room), room=ctx.room)
    await session.generate_reply(
        instructions=(
            "Presentate como asesora de tu empresa "
            "y preguntá al cliente en qué podés ayudarlo."
        )
    )


if __name__ == "__main__":
    logger.info("Backend de negocio: %s", os.environ["AGENT_API_URL"])
    logger.info("Prefijo de room: %s", ROOM_PREFIX)
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint))
