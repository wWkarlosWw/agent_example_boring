'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
  type RemoteParticipant,
  type TrackPublication,
  type Participant,
} from 'livekit-client';

export const LIVEKIT_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL || '';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || ''; // basePath del proyecto (ej. '/ferrotodo')

export type OnboardingState =
  | 'loading'
  | 'ready'
  | 'connecting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'complete';

/** Tarjetas que el agente empuja al frontend vía data channel. */
export type ResultKind =
  | 'productos'
  | 'cotizacion'
  | 'solicitud_creada'
  | 'pedido_creado'
  | 'pedido_estado'
  | 'mensaje';

export interface VozResult {
  id: string;
  kind: ResultKind;
  titulo?: string;
  texto?: string;
  payload?: Record<string, unknown>;
}

interface UseVoiceAgentReturn {
  state: OnboardingState;
  audioLevel: number;
  results: VozResult[];
  muted: boolean;
  error: string | null;
  start: () => Promise<void>;
  toggleMute: () => void;
  endSession: () => void;
  restart: () => void;
}

async function fetchToken(userId: string) {
  const response = await fetch(`${BASE}/api/livekit-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!response.ok) throw new Error(`Token error: ${response.status}`);
  return response.json() as Promise<{ token: string; url: string; roomName: string }>;
}

let _seq = 0;
const rid = () => `r${Date.now()}_${_seq++}`;

export function useVoiceAgent(): UseVoiceAgentReturn {
  const [state, setState] = useState<OnboardingState>('ready');
  const [audioLevel, setAudioLevel] = useState(0);
  const [results, setResults] = useState<VozResult[]>([]);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roomRef = useRef<Room | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stateRef = useRef<OnboardingState>('ready');

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      roomRef.current?.disconnect();
    };
  }, []);

  const monitor = useCallback((room: Room) => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      const lp = room.localParticipant;
      const mic = Array.from(lp.trackPublications.values()).find(
        (pub) => pub.track?.kind === Track.Kind.Audio,
      );
      if (mic?.track) setAudioLevel(lp.audioLevel ?? 0);
    }, 50);
  }, []);

  const pushResult = useCallback((r: Omit<VozResult, 'id'>) => {
    setResults((prev) => [{ id: rid(), ...r }, ...prev].slice(0, 12));
  }, []);

  const start = useCallback(async () => {
    setState('connecting');
    setError(null);

    try {
      try {
        const ctx = new AudioContext();
        await ctx.resume();
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {}

      const userId = `cliente-${Date.now()}`;
      const { token, url } = await fetchToken(userId);
      const livekitUrl = url || LIVEKIT_URL;
      if (!livekitUrl) throw new Error('LiveKit URL no configurada');

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room.on(
        RoomEvent.TrackSubscribed,
        (track: RemoteTrack, _p: RemoteTrackPublication, _rp: RemoteParticipant) => {
          if (track.kind === Track.Kind.Audio) {
            document.querySelectorAll('#agent-audio').forEach((el) => el.remove());
            const el = track.attach();
            el.id = 'agent-audio';
            el.autoplay = true;
            el.setAttribute('playsinline', '');
            el.volume = 1.0;
            el.style.display = 'none';
            document.body.appendChild(el);
            el.play().catch(() => {
              const resume = () => {
                el.play().catch(() => {});
                document.removeEventListener('click', resume);
                document.removeEventListener('touchstart', resume);
              };
              document.addEventListener('click', resume, { once: true });
              document.addEventListener('touchstart', resume, { once: true });
            });
            if (stateRef.current !== 'complete') setState('speaking');
          }
        },
      );

      room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio) track.detach().forEach((el) => el.remove());
      });

      room.on(RoomEvent.TrackMuted, (pub: TrackPublication, p: Participant) => {
        if (pub.track?.kind === Track.Kind.Audio && p !== room.localParticipant && stateRef.current !== 'complete') {
          setState('listening');
        }
      });
      room.on(RoomEvent.TrackUnmuted, (pub: TrackPublication, p: Participant) => {
        if (pub.track?.kind === Track.Kind.Audio && p !== room.localParticipant && stateRef.current !== 'complete') {
          setState('speaking');
        }
      });

      room.on(RoomEvent.DataReceived, (payload: Uint8Array) => {
        try {
          const data = JSON.parse(new TextDecoder().decode(payload));
          switch (data.type) {
            case 'productos':
              pushResult({ kind: 'productos', titulo: 'Productos', payload: data });
              return;
            case 'cotizacion':
              pushResult({ kind: 'cotizacion', titulo: `Cotización ${data.numero ?? ''}`, payload: data });
              return;
            case 'solicitud_creada':
              pushResult({ kind: 'solicitud_creada', titulo: `Solicitud ${data.numero ?? ''}`, payload: data });
              return;
            case 'pedido_creado':
              pushResult({ kind: 'pedido_creado', titulo: `Pedido ${data.numero ?? ''}`, payload: data });
              return;
            case 'pedido_estado':
              pushResult({ kind: 'pedido_estado', titulo: `Pedido ${data.numero ?? ''}`, payload: data });
              return;
            case 'mensaje':
              pushResult({ kind: 'mensaje', texto: data.text, payload: data });
              return;
          }
        } catch {}
      });

      room.on(
        RoomEvent.ParticipantAttributesChanged,
        (attrs: Record<string, string>) => {
          const ag = attrs['lk.agent.state'];
          if (ag && stateRef.current !== 'complete') {
            if (ag === 'listening') setState('listening');
            else if (ag === 'thinking') setState('processing');
            else if (ag === 'speaking') setState('speaking');
          }
        },
      );

      room.on(RoomEvent.Disconnected, () => {
        if (stateRef.current !== 'complete') setState('ready');
      });

      let attempts = 0;
      let lastErr: unknown = null;
      while (attempts < 3) {
        try {
          await room.connect(livekitUrl, token);
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          attempts++;
          if (attempts < 3) await new Promise((r) => setTimeout(r, 800 * attempts));
        }
      }
      if (lastErr) throw lastErr;

      await room.localParticipant.setMicrophoneEnabled(true);
      setMuted(false);
      monitor(room);
      setState('listening');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Error al conectar';
      const friendly = /signal connection|websocket/i.test(raw)
        ? 'No se pudo conectar al servidor de voz. Revisá tu red y permití el host de LiveKit, y reintentá.'
        : raw;
      setError(friendly);
      setState('ready');
    }
  }, [monitor, pushResult]);

  const toggleMute = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    room.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
  }, [muted]);

  const endSession = useCallback(() => {
    roomRef.current?.disconnect();
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setState('complete');
  }, []);

  const restart = useCallback(() => {
    roomRef.current?.disconnect();
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    document.querySelectorAll('#agent-audio').forEach((el) => el.remove());
    roomRef.current = null;
    setResults([]);
    setError(null);
    setAudioLevel(0);
    setMuted(false);
    setState('ready');
  }, []);

  return { state, audioLevel, results, muted, error, start, toggleMute, endSession, restart };
}
