// GET /api/chat/usage?period=today&model=llama-3.1-8b-instant
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { getUsageStats } from '@/lib/services/chat.service';
import { usageQuerySchema } from '@/lib/validator/chat';

export async function GET(req: Request) {
  const session = await getServerSession();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { searchParams } = new URL(req.url);
    const query = usageQuerySchema.parse({
      period: searchParams.get('period'),
      model: searchParams.get('model'),
    });

    const stats = await getUsageStats(session.user.id, query.period, query.model);
    return NextResponse.json({ success: true, data: stats });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Invalid query' }, { status: 400 });
  }
}