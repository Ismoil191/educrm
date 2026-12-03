"use client";

import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Bot, SendHorizonal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Простой рендер markdown-подобного текста: абзацы, списки, **жирный**. */
function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="grid gap-1">
      {lines.map((line, i) => {
        const bullet = /^\s*[-*•]\s+/.test(line);
        const content = line.replace(/^\s*[-*•]\s+/, "");
        const parts = content.split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
          p.startsWith("**") && p.endsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : <span key={j}>{p}</span>,
        );
        if (!line.trim()) return <div key={i} className="h-1" />;
        return bullet ? (
          <div key={i} className="flex gap-2 pl-1">
            <span>•</span>
            <span>{parts}</span>
          </div>
        ) : (
          <p key={i}>{parts}</p>
        );
      })}
    </div>
  );
}

function messageText(m: UIMessage) {
  return m.parts
    .filter((p) => p.type === "text")
    .map((p) => (p as { text: string }).text)
    .join("");
}

function sourcesOf(m: UIMessage): string[] {
  const part = m.parts.find((p) => p.type === "data-sources") as { data?: { sources?: string[] } } | undefined;
  return part?.data?.sources ?? [];
}

export function Chat({
  api,
  suggestions,
  placeholder = "Задайте вопрос…",
  greeting,
  maxLength = 500,
  showSources = false,
  footer,
  className,
}: {
  api: string;
  suggestions: string[];
  placeholder?: string;
  greeting?: string;
  maxLength?: number;
  showSources?: boolean;
  footer?: (messages: UIMessage[]) => React.ReactNode;
  className?: string;
}) {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api }),
  });
  const bottom = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    sendMessage({ text: t.slice(0, maxLength) });
    setInput("");
  }

  return (
    <div className={cn("flex min-h-0 flex-col rounded-xl border border-slate-200 bg-slate-50", className)}>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {greeting && messages.length === 0 && (
          <div className="flex gap-2">
            <Bot className="mt-1 size-5 shrink-0 text-indigo-600" />
            <div className="max-w-[85%] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">{greeting}</div>
          </div>
        )}
        {messages.map((m, i) => {
          const text = messageText(m);
          const waiting = busy && i === messages.length - 1;
          // Ответ без текста и без ожидания — модель упала. Пустой пузырь не показываем: ниже выводится ошибка.
          if (m.role !== "user" && !text && !waiting) return null;
          return m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-xl bg-indigo-600 px-3 py-2 text-sm whitespace-pre-wrap text-white">
                {messageText(m)}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex gap-2">
              <Bot className="mt-1 size-5 shrink-0 text-indigo-600" />
              <div className="max-w-[85%] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                {text ? <RichText text={text} /> : <span className="text-slate-400">ищу данные…</span>}
                {showSources && sourcesOf(m).length > 0 && (
                  <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                    Источники: {sourcesOf(m).join(", ")}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        {status === "submitted" && (
          <div className="flex gap-2 text-sm text-slate-500">
            <Bot className="size-5 text-indigo-600" /> печатает…
          </div>
        )}
        {error && (
          <p className="text-sm text-red-600">Не удалось получить ответ. Попробуйте ещё раз чуть позже.</p>
        )}
        {footer?.(messages)}
        <div ref={bottom} />
      </div>

      <div className="border-t border-slate-200 bg-white p-3">
        <div className="mb-2 flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => send(s)}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <Textarea
            value={input}
            maxLength={maxLength}
            rows={1}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder={placeholder}
            className="min-h-9 resize-none"
          />
          <Button type="submit" size="icon-lg" disabled={busy || !input.trim()} aria-label="Отправить">
            <SendHorizonal />
          </Button>
        </form>
      </div>
    </div>
  );
}
