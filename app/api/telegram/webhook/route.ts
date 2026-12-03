import { Bot, InlineKeyboard, Keyboard, webhookCallback, type Context } from "grammy";
import {
  activeCourses,
  createTelegramLead,
  debtText,
  linkParent,
  notifyManagers,
  notifyManagersAboutLead,
  scheduleText,
  setTelegramLeadCourse,
} from "@/lib/telegram";
import { contactFullName, courseCallbackData, escapeHtml, normalizePhone, parseCourseCallback } from "@/lib/telegram-leads";
import { rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;

// Telegram-бот: родители (SPEC п. 7.2) и приём заявок (SPEC п. 7.3).
// Telegram присылает заголовок X-Telegram-Bot-Api-Secret-Token — grammY сверяет его с TELEGRAM_WEBHOOK_SECRET.

const APPLY_BUTTON = "📝 Оставить заявку (отправить номер)";

const HELP = [
  "📝 /apply — оставить заявку на курс",
  "",
  "Для родителей:",
  "/start КОД — привязать ребёнка (код выдаёт администратор)",
  "/schedule — расписание",
  "/debt — долг по оплате",
].join("\n");

let handler: ((req: Request) => Promise<Response>) | null = null;

function getHandler() {
  if (handler) return handler;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) return null;

  const bot = new Bot(token);
  const html = { parse_mode: "HTML" as const };
  // Кнопка «отправить номер»: Telegram сам пришлёт контакт пользователя — номер не нужно вводить руками
  const contactKeyboard = new Keyboard().requestContact(APPLY_BUTTON).resized().oneTime();

  const askContact = (ctx: Context) =>
    ctx.reply("Чтобы оставить заявку, нажмите кнопку ниже — мы получим ваше имя и номер телефона.", {
      reply_markup: contactKeyboard,
    });

  bot.command("start", async (ctx) => {
    const code = ctx.match?.toString() ?? "";
    if (!code) {
      await ctx.reply(
        "Здравствуйте! Это бот учебного центра.\n\n" +
          "📝 Хотите записаться на курс? Нажмите кнопку ниже — менеджер свяжется с вами.\n\n" +
          "Родителям студентов: отправьте /start КОД — код из 6 символов выдаёт администратор центра.",
        { reply_markup: contactKeyboard },
      );
      return;
    }
    await ctx.reply(await linkParent(ctx.chat.id, code), html);
  });
  bot.command("apply", (ctx) => askContact(ctx));
  bot.command("schedule", async (ctx) => ctx.reply(await scheduleText(ctx.chat.id), html));
  bot.command("debt", async (ctx) => ctx.reply(await debtText(ctx.chat.id), html));
  bot.command("help", (ctx) => ctx.reply(HELP));
  // chat_id нужен админу, чтобы включить уведомления о заявках (TELEGRAM_MANAGER_CHAT_IDS)
  bot.command("id", (ctx) =>
    ctx.reply(
      `Ваш chat_id: <code>${ctx.chat.id}</code>\n` +
        "Чтобы получать сюда уведомления о новых заявках, администратор добавляет его в переменную TELEGRAM_MANAGER_CHAT_IDS на Vercel.",
      html,
    ),
  );

  // Заявка: пользователь поделился своим контактом
  bot.on("message:contact", async (ctx) => {
    const contact = ctx.message.contact;
    if (!ctx.from || contact.user_id !== ctx.from.id) {
      await ctx.reply("Пожалуйста, отправьте свой номер кнопкой ниже.", { reply_markup: contactKeyboard });
      return;
    }
    if (!rateLimit(`tg-lead:${ctx.chat.id}`, 3, 10 * 60_000)) {
      await ctx.reply("Слишком много заявок. Попробуйте позже.", { reply_markup: { remove_keyboard: true } });
      return;
    }

    const fullName = contactFullName(contact.first_name, contact.last_name);
    const phone = normalizePhone(contact.phone_number);
    const username = ctx.from.username ?? null;
    const lead = await createTelegramLead({ fullName, phone, username });
    if (!lead) {
      await ctx.reply("Не удалось сохранить заявку. Попробуйте ещё раз позже.", { reply_markup: { remove_keyboard: true } });
      return;
    }

    await ctx.reply(
      lead.isNew
        ? "✅ Спасибо! Заявка принята, менеджер свяжется с вами."
        : "✅ Ваша заявка уже у нас, менеджер свяжется с вами.",
      { reply_markup: { remove_keyboard: true } },
    );
    if (lead.isNew) {
      await notifyManagersAboutLead({ fullName, phone, source: "Telegram-бот", telegramUsername: username });
    }

    const courses = await activeCourses();
    if (lead.isNew && courses.length) {
      const kb = new InlineKeyboard();
      for (const c of courses) kb.text(c.name, courseCallbackData(lead.id, c.id)).row();
      kb.text("Пока не знаю", courseCallbackData(lead.id, null));
      await ctx.reply("Какой курс вас интересует?", { reply_markup: kb });
    }
  });

  // Выбор курса после заявки
  bot.callbackQuery(/^lead:/, async (ctx) => {
    const parsed = parseCourseCallback(ctx.callbackQuery.data);
    const result = parsed ? await setTelegramLeadCourse(parsed.leadId, parsed.coursePrefix) : null;
    await ctx.answerCallbackQuery();
    if (!result) {
      await ctx.editMessageText("Спасибо! Менеджер уточнит детали при звонке.").catch(() => {});
      return;
    }
    await ctx
      .editMessageText(
        result.courseName
          ? `Отлично, курс «${escapeHtml(result.courseName)}». Менеджер свяжется с вами.`
          : "Хорошо, менеджер поможет выбрать курс.",
        html,
      )
      .catch(() => {});
    if (result.courseName) {
      await notifyManagers(`📚 ${escapeHtml(result.fullName)} выбрал(а) курс: <b>${escapeHtml(result.courseName)}</b>`);
    }
  });

  bot.on("message", (ctx) => ctx.reply(HELP));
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
