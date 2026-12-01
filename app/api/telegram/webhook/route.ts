import { Bot, webhookCallback } from "grammy";
import { debtText, linkParent, scheduleText } from "@/lib/telegram";

export const maxDuration = 30;

// Telegram-бот для родителей (SPEC п. 7.2).
// Telegram присылает заголовок X-Telegram-Bot-Api-Secret-Token — grammY сверяет его с TELEGRAM_WEBHOOK_SECRET.

let handler: ((req: Request) => Promise<Response>) | null = null;

function getHandler() {
  if (handler) return handler;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) return null;

  const bot = new Bot(token);
  const html = { parse_mode: "HTML" as const };

  bot.command("start", async (ctx) => {
    const code = ctx.match?.toString() ?? "";
    if (!code) {
      await ctx.reply(
        "Здравствуйте! Это бот учебного центра для родителей.\nОтправьте: /start КОД — код из 6 символов выдаёт администратор центра.",
      );
      return;
    }
    await ctx.reply(await linkParent(ctx.chat.id, code), html);
  });
  bot.command("schedule", async (ctx) => ctx.reply(await scheduleText(ctx.chat.id), html));
  bot.command("debt", async (ctx) => ctx.reply(await debtText(ctx.chat.id), html));
  bot.command("help", (ctx) =>
    ctx.reply("/start КОД — привязать ребёнка\n/schedule — расписание\n/debt — долг по оплате"),
  );
  bot.on("message", (ctx) => ctx.reply("Команды: /schedule — расписание, /debt — долг, /help — помощь"));
  bot.catch(() => {
    // не роняем webhook из-за ошибки одного сообщения
  });

  handler = webhookCallback(bot, "std/http", { secretToken: secret });
  return handler;
}

export async function POST(req: Request) {
  const h = getHandler();
  if (!h) return new Response("Telegram-бот не настроен", { status: 503 });
  return h(req);
}
