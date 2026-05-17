// POST /api/chat/sessions & GET /api/chat/sessions
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { createChatSession, getUserSessions } from '@/lib/services/chat.service';
import { createSessionSchema, listSessionsSchema } from '@/lib/validator/chat';

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const json = await req.json();
    const input = createSessionSchema.parse(json);
    const newSession = await createChatSession(session.user.id, input);
    return NextResponse.json({ success: true, data: newSession }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Invalid input' }, { status: 400 });
  }
}

export async function GET(req: Request) {
  const session = await getServerSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const query = listSessionsSchema.parse({
      limit: searchParams.get('limit'),
      cursor: searchParams.get('cursor'),
      archived: searchParams.get('archived') === 'true',
    });
    
    const sessions = await getUserSessions(session.user.id, query);
    const nextCursor = sessions.length > query.limit ? sessions[sessions.length - 1].id : null;
    
    return NextResponse.json({ 
      success: true, 
      data: sessions.slice(0, query.limit),
      nextCursor 
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Invalid query' }, { status: 400 });
  }
}