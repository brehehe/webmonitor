import { Bot } from "grammy";
import type { UrlRepository } from "./db/repository";
import { formatHourlyRecapMessage, formatScanResultsMessage } from "./formatter";
import type { MonitorService, Notifier } from "./monitor";
import type { AppConfig } from "./types";
import { normalizeHttpUrl } from "./utils";

const TELEGRAM_MAX_MESSAGE_LENGTH = 4000;

function splitMessage(text: string, maxLength = TELEGRAM_MAX_MESSAGE_LENGTH): string[] {
  if (text.length <= maxLength) return [text];

  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > maxLength) {
    let splitIdx = remaining.lastIndexOf("\n", maxLength);
    if (splitIdx <= 0) {
      splitIdx = maxLength;
    }
    chunks.push(remaining.slice(0, splitIdx));
    remaining = remaining.slice(splitIdx).replace(/^\n+/, "");
  }
  if (remaining.length > 0) {
    chunks.push(remaining);
  }
  return chunks;
}

export class TelegramNotifier implements Notifier {
  constructor(
    private readonly bot: Bot,
    private readonly allowedChatIds: number[]
  ) {}

  async broadcast(message: string): Promise<void> {
    const chunks = splitMessage(message);
    for (const chatId of this.allowedChatIds) {
      for (const chunk of chunks) {
        try {
          await this.bot.api.sendMessage(chatId, chunk);
        } catch (err) {
          console.error(`[Telegram] Failed to send message to chat ${chatId}:`, err);
        }
      }
    }
  }
}

export function createTelegramBot(
  config: AppConfig,
  repo: UrlRepository,
  getMonitor: () => MonitorService
): Bot {
  const bot = new Bot(config.telegramBotToken);
  const allowedSet = new Set(config.allowedChatIds);

  // Whitelist middleware: only allow configured chat/group IDs
  bot.use(async (ctx, next) => {
    const chatId = ctx.chat?.id;
    if (!chatId || !allowedSet.has(chatId)) {
      console.warn(`[Telegram] Unauthorized access attempt from chatId=${chatId ?? "unknown"}`);
      return;
    }
    await next();
  });

  const helpText = [
    "🤖 Web Monitor Bot",
    "",
    "Perintah yang tersedia:",
    "/list - Lihat daftar semua URL yang dimonitor",
    "/status - Scan ulang & lihat status terbaru semua URL",
    "/check - Jalankan scan manual sekarang",
    "/add <url> [label] - Tambah URL baru",
    "/remove <url> - Hapus URL dari monitoring",
    "/pause <url> - Jeda monitoring URL",
    "/resume <url> - Lanjutkan monitoring URL",
    "/help - Tampilkan pesan bantuan ini",
  ].join("\n");

  bot.command(["start", "help"], async (ctx) => {
    await ctx.reply(helpText);
  });

  bot.command("list", async (ctx) => {
    const urls = await repo.listUrls(false);
    if (urls.length === 0) {
      await ctx.reply("Belum ada URL yang terdaftar. Gunakan /add <url> untuk menambahkan.");
      return;
    }

    const lines = urls.map((u, idx) => {
      const state = u.is_active ? "AKTIF" : "PAUSED";
      const label = u.label ? ` (${u.label})` : "";
      return `${idx + 1}. ${u.url}${label} — [${state}]`;
    });

    for (const chunk of splitMessage(`📋 Daftar URL Monitor (${urls.length}):\n\n${lines.join("\n")}`)) {
      await ctx.reply(chunk);
    }
  });

  bot.command("status", async (ctx) => {
    await ctx.reply("🔄 Sedang scan ulang semua URL aktif untuk status terbaru...");
    await getMonitor().runScanCycle();
    const urls = await repo.listUrls(false);
    const message = formatHourlyRecapMessage(urls, config.timezone);
    for (const chunk of splitMessage(message)) {
      await ctx.reply(chunk);
    }
  });

  bot.command("check", async (ctx) => {
    await ctx.reply("🔍 Sedang melakukan scan manual semua URL aktif...");
    const results = await getMonitor().runScanCycle();
    if (results.length === 0) {
      await ctx.reply("Tidak ada URL aktif untuk dicek (atau scan lain sedang berjalan).");
      return;
    }
    const message = formatScanResultsMessage(results, config.timezone);
    for (const chunk of splitMessage(message)) {
      await ctx.reply(chunk);
    }
  });

  bot.command("add", async (ctx) => {
    const rawArgs = ctx.match?.trim() ?? "";
    const [rawUrl, ...labelParts] = rawArgs.split(/\s+/);
    const normalized = rawUrl ? normalizeHttpUrl(rawUrl) : null;

    if (!normalized) {
      await ctx.reply("Format salah. Gunakan: /add https://example.com [Nama Label]");
      return;
    }

    const label = labelParts.length > 0 ? labelParts.join(" ") : null;

    try {
      const created = await repo.addUrl(normalized, label);
      await ctx.reply(`✅ URL ditambahkan ke monitoring:\n${created.url}${created.label ? ` (${created.label})` : ""}`);
    } catch (err) {
      const pgCode = (err as { code?: string })?.code;
      if (pgCode === "23505") {
        await ctx.reply(`⚠️ URL sudah terdaftar: ${normalized}`);
        return;
      }
      console.error("[Telegram] Error adding URL:", err);
      await ctx.reply("❌ Gagal menambahkan URL ke database.");
    }
  });

  bot.command("remove", async (ctx) => {
    const rawUrl = ctx.match?.trim() ?? "";
    const normalized = rawUrl ? normalizeHttpUrl(rawUrl) : null;
    if (!normalized) {
      await ctx.reply("Format salah. Gunakan: /remove https://example.com");
      return;
    }

    const deleted = await repo.removeUrl(normalized);
    if (!deleted) {
      await ctx.reply(`⚠️ URL tidak ditemukan: ${normalized}`);
      return;
    }
    await ctx.reply(`🗑️ URL dihapus dari monitoring: ${normalized}`);
  });

  bot.command("pause", async (ctx) => {
    const rawUrl = ctx.match?.trim() ?? "";
    const normalized = rawUrl ? normalizeHttpUrl(rawUrl) : null;
    if (!normalized) {
      await ctx.reply("Format salah. Gunakan: /pause https://example.com");
      return;
    }

    const updated = await repo.setUrlActive(normalized, false);
    if (!updated) {
      await ctx.reply(`⚠️ URL tidak ditemukan: ${normalized}`);
      return;
    }
    await ctx.reply(`⏸️ Monitoring dijeda untuk: ${normalized}`);
  });

  bot.command("resume", async (ctx) => {
    const rawUrl = ctx.match?.trim() ?? "";
    const normalized = rawUrl ? normalizeHttpUrl(rawUrl) : null;
    if (!normalized) {
      await ctx.reply("Format salah. Gunakan: /resume https://example.com");
      return;
    }

    const updated = await repo.setUrlActive(normalized, true);
    if (!updated) {
      await ctx.reply(`⚠️ URL tidak ditemukan: ${normalized}`);
      return;
    }
    await ctx.reply(`▶️ Monitoring dilanjutkan untuk: ${normalized}`);
  });

  bot.catch((err) => {
    console.error("[Telegram] Bot error:", err.error);
  });

  return bot;
}
