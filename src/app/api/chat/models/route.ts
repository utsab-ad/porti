// GET /api/chat/models
import { NextResponse } from 'next/server';
import { getAvailableModels } from '@/lib/services/chat.service';

export async function GET() {
  try {
    const models = await getAvailableModels();
    return NextResponse.json({ success: true, data: models });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to fetch models' }, { status: 500 });
  }
}