// lib/services/chat.service.ts
import { prisma } from '@/lib/prisma';
import { redis, CACHE_TTL, withCache } from '@/lib/redis';
import { MODELS } from '@/lib/ai/provider/groq';
import { streamText, LanguageModel } from 'ai';
import { groqModels, GroqModelKey } from '@/lib/ai/provider/groq-ai-sdk';
import { CreateSessionInput, SendMessageInput } from '@/lib/validator/chat';

// Cache key helpers
const cacheKeys = {
  modelsList: 'chat:models:list',
  userSessions: (userId: string) => `chat:sessions:${userId}`,
  session: (sessionId: string) => `chat:session:${sessionId}`,
};

// ✅ List available models (cached)
export async function getAvailableModels() {
  return withCache(
    cacheKeys.modelsList,
    async () => {
      return Object.entries(MODELS).map(([key, config]) => ({
        id: key,
        name: config.name,
        maxTokens: config.maxTokens,
        maxRequests: config.maxRequests,
        tokenPerMinute: config.tokenPerMinute,
      }));
    },
    CACHE_TTL.HOUR
  );
}

// ✅ Create chat session
export async function createChatSession(userId: string, input: CreateSessionInput) {
  const session = await prisma.chatSession.create({
    data: {
      userId,
      title: input.title,
      metadata: input.metadata,
    },
  });

  // Invalidate user sessions cache
  await invalidateUserSessionsCache(userId);
  
  return session;
}

// ✅ List user sessions (cached with cursor pagination)
export async function getUserSessions(userId: string, { limit, cursor, archived }: any) {
  const cacheKey = `${cacheKeys.userSessions(userId)}:${limit}:${cursor ?? 'null'}:${archived ?? 'null'}`;
  
  return withCache(
    cacheKey,
    async () => {
      return prisma.chatSession.findMany({
        where: { userId, isArchived: archived },
        orderBy: { updatedAt: 'desc' },
        take: limit + 1,
        cursor: cursor ? { id: cursor } : undefined,
        select: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
          isArchived: true,
          _count: { select: { messages: true } },
        },
      });
    },
    CACHE_TTL.FIVE_MINUTES
  );
}

// ✅ Get session with messages
export async function getSessionWithMessages(sessionId: string, userId: string) {
  const cacheKey = cacheKeys.session(sessionId);
  
  return withCache(
    cacheKey,
    async () => {
      const session = await prisma.chatSession.findUnique({
        where: { id: sessionId, userId },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              role: true,
              content: true,
              model: true,
              inputTokens: true,
              outputTokens: true,
              totalTokens: true,
              createdAt: true,
              parentId: true,
              metadata: true,
            },
          },
        },
      });
      return session;
    },
    CACHE_TTL.FIVE_MINUTES
  );
}

// ✅ Stream chat response with usage tracking
export async function streamChatResponse({
  userId,
  sessionId,
  input,
  onFinal,
}: {
  userId: string;
  sessionId: string;
  input: SendMessageInput;
  onFinal?: (messageId: string, usage: any) => Promise<void>;
}) {
  const modelConfig = groqModels[input.model as GroqModelKey];
  if (!modelConfig) throw new Error(`Model ${input.model} not configured`);

  // ⚠️ Rate limiting check (basic - expand with Redis for production)
  await checkRateLimit(userId, input.model, modelConfig.config);

  // Save user message first
  const userMessage = await prisma.chatMessage.create({
    data: {
      sessionId,
      role: 'user',
      content: input.content,
      parentId: input.parentId,
    },
  });

  // Prepare messages for AI SDK
  const history = await prisma.chatMessage.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'asc' },
    take: 20, // context window management
  });

  const messages = [
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user' as const, content: input.content },
  ];

  // Stream with AI SDK
  const result = streamText({
    model: modelConfig.model as LanguageModel,
    messages,
    maxTokens: modelConfig.config.maxTokens,
    onFinish: async (event) => {
      // Save assistant response
      const assistantMessage = await prisma.chatMessage.create({
        data: {
          sessionId,
          role: 'assistant',
          content: event.text,
          model: input.model,
          inputTokens: event.usage.promptTokens,
          outputTokens: event.usage.completionTokens,
          totalTokens: event.usage.totalTokens,
          parentId: userMessage.id,
          metadata: {
            finishReason: event.finishReason,
            timings: event.timings,
            ...input.metadata,
          },
        },
      });

      // Track usage
      await trackModelUsage({
        userId,
        sessionId,
        messageId: assistantMessage.id,
        model: input.model,
        inputTokens: event.usage.promptTokens,
        outputTokens: event.usage.completionTokens,
        totalTokens: event.usage.totalTokens,
        success: true,
      });

      // Update session timestamp & auto-generate title if first message
      await prisma.chatSession.update({
        where: { id: sessionId },
        data: {
          updatedAt: new Date(),
          title: (prev) => prev?.title || input.content.slice(0, 50) + '...',
        },
      });

      // Invalidate caches
      await invalidateSessionCache(sessionId);
      await invalidateUserSessionsCache(userId);

      await onFinal?.(assistantMessage.id, event.usage);
    },
    onError: async (error) => {
      await trackModelUsage({
        userId,
        sessionId,
        model: input.model,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        success: false,
        error: error.message,
      });
    },
  });

  return result.toAIStreamResponse();
}

// ✅ Usage tracking helper
export async function trackModelUsage(data: {
  userId: string;
  sessionId?: string;
  messageId?: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  success: boolean;
  error?: string;
  requestId?: string;
}) {
  return prisma.modelUsage.create({
    data: {
      userId: data.userId,
      sessionId: data.sessionId,
      messageId: data.messageId,
      model: data.model,
      inputTokens: data.inputTokens,
      outputTokens: data.outputTokens,
      totalTokens: data.totalTokens,
      requestId: data.requestId ?? crypto.randomUUID(),
      success: data.success,
      error: data.error,
    },
  });
}

// ✅ Get usage statistics
export async function getUsageStats(userId: string, period: 'today' | 'week' | 'month' | 'total', model?: string) {
  const dateFilter = getDateFilter(period);
  
  const stats = await prisma.modelUsage.groupBy({
    by: ['model'],
    where: {
      userId,
      createdAt: dateFilter,
      ...(model && { model }),
      success: true,
    },
    _sum: {
      inputTokens: true,
      outputTokens: true,
      totalTokens: true,
    },
    _count: {
      id: true,
    },
    orderBy: { _sum: { totalTokens: 'desc' } },
  });

  const totals = stats.reduce((acc, curr) => ({
    requests: acc.requests + curr._count.id,
    inputTokens: acc.inputTokens + (curr._sum.inputTokens || 0),
    outputTokens: acc.outputTokens + (curr._sum.outputTokens || 0),
    totalTokens: acc.totalTokens + (curr._sum.totalTokens || 0),
  }), { requests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 });

  return { byModel: stats, totals, period };
}

// ✅ Rate limiting (expand with Redis for production)
async function checkRateLimit(userId: string, model: string, config: typeof MODELS[keyof typeof MODELS]) {
  const key = `ratelimit:${userId}:${model}:${Date.now() - 60000}`;
  const count = await redis.get<number>(key) ?? 0;
  
  if (count >= config.maxRequests) {
    throw new Error(`Rate limit exceeded for ${model}. Try again later.`);
  }
  
  await redis.set(key, count + 1, { ex: 60 });
}

// 🗑️ Cache invalidation helpers
async function invalidateSessionCache(sessionId: string) {
  await redis.del(cacheKeys.session(sessionId));
}

async function invalidateUserSessionsCache(userId: string) {
  // Delete all cursor variations (simple approach - use SCAN for production)
  await redis.del(cacheKeys.userSessions(userId));
}

function getDateFilter(period: string) {
  const now = new Date();
  switch (period) {
    case 'today':
      return { gte: new Date(now.setHours(0,0,0,0)) };
    case 'week':
      return { gte: new Date(now.getTime() - 7*24*60*60*1000) };
    case 'month':
      return { gte: new Date(now.getTime() - 30*24*60*60*1000) };
    default:
      return undefined;
  }
}