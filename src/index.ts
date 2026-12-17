import { loadConfig } from "./config";
import { createDbClient } from "./db/client";
import { runMigrations } from "./db/migrate";
import { UrlRepository } from "./db/repository";
import { MonitorService } from "./monitor";
import { createTelegramBot, TelegramNotifier } from "./telegram";

async function main(): Promise<void> {
  const config = loadConfig();
  const sql = createDbClient(config.databaseUrl);

  console.log("[App] Running PostgreSQL migrations...");
  await runMigrations(sql);

  const repo = new UrlRepository(sql);
  let monitor!: MonitorService;

  const bot = createTelegramBot(config, repo, () => monitor);
  const notifier = new TelegramNotifier(bot, config.allowedChatIds);
  monitor = new MonitorService(repo, notifier, config);

  const shutdown = async (signal: string) => {
    console.log(`[App] Received ${signal}, shutting down gracefully...`);
    monitor.stop();
    await bot.stop();
    await sql.end({ timeout: 5 });
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  monitor.start();
  console.log("[App] Starting Telegram bot long-polling...");
  await bot.start({
    onStart: (botInfo) => {
      console.log(`[Telegram] Bot @${botInfo.username} is online.`);
    },
  });
}

main().catch((err) => {
  console.error("[App] Fatal startup error:", err);
  process.exit(1);
});
