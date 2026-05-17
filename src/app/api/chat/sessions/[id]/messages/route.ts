// POST /api/chat/sessions/[id]/messages (STREAMING)
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { streamChatResponse } from '@/lib/services/chat.service';
import { sendMessageSchema } from '@/lib/validator/chat';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { id: sessionId } = await params;
    const json = await req.json();
    const input = sendMessageSchema.parse(json);

    // Verify session ownership
    const chatSession = await prisma.chatSession.findUnique({
      where: { id: sessionId, userId: session.user.id },
    });
    if (!chatSession) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const stream = await streamChatResponse({
      userId: session.user.id,
      sessionId,
      input,
      onFinal: async (messageId, usage) => {
        // Optional: emit WebSocket event, update analytics, etc.
        console.log(`Message ${messageId} completed:`, usage);
      },
    });

    return stream;
  } catch (error: any) {
    console.error('Chat error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Chat failed' }, { status: 500 });
  }
}