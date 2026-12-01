import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { chatModel } from "@/lib/ai/provider";
import { assistantSystemPrompt, buildAssistantTools } from "@/lib/ai/tools";

export const maxDuration = 60;

// AI-ассистент (SPEC п. 5): только для вошедших; tools по роли + RLS текущего пользователя.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Требуется вход" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { messages?: UIMessage[] } | null;
  const messages = (body?.messages ?? []).slice(-20);
  if (!messages.length) return Response.json({ error: "Пустой запрос" }, { status: 400 });

  const supabase = await createClient(); // клиент текущего пользователя, НЕ service role
  const result = streamText({
    model: chatModel(),
    instructions: assistantSystemPrompt(user.role, user.fullName),
    messages: await convertToModelMessages(messages),
    tools: buildAssistantTools({ supabase, role: user.role, userId: user.id }),
    stopWhen: isStepCount(6),
    temperature: 0,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
