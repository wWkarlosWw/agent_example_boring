import { NextRequest, NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';

const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || '';
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET || '';
const ROOM_PREFIX = process.env.LIVEKIT_ROOM_PREFIX || 'agent-';

/**
 * Genera un token JWT para conectar al room de voz.
 * El room se prefija con ROOM_PREFIX (default "agent-") para que el router
 * de main.py despache al agente correcto.
 */
export async function POST(req: NextRequest) {
  try {
    const { userId } = await req.json();

    if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
      return NextResponse.json(
        { error: 'LiveKit credentials not configured' },
        { status: 500 },
      );
    }

    const roomName = `${ROOM_PREFIX}${userId}-${Date.now()}`;
    const participantName = userId || `cliente-${Date.now()}`;

    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: participantName,
      ttl: '20m',
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
    });

    const token = await at.toJwt();

    return NextResponse.json({
      token,
      url: process.env.NEXT_PUBLIC_LIVEKIT_URL || '',
      roomName,
    });
  } catch (error) {
    console.error('Error generating LiveKit token:', error);
    return NextResponse.json({ error: 'Failed to generate token' }, { status: 500 });
  }
}
