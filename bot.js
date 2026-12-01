require("dotenv").config();
const { parseName, checkDomain } = require("./utils/domain");

const TOKEN = process.env.BOT_TOKEN;
if (!TOKEN) {
  console.error("BOT_TOKEN .env faylida yo'q (@BotFather dan oling)");
  process.exit(1);
}

const MAX_NAMES = 5; // per message, keeps WHOIS load low (registry ToS forbids high-volume queries)
const HELP =
  "Domen nomini yuboring, .uz zonasida band yoki bo'shligini tekshiraman.\n\n" +
  "Misollar:\n  nom\n  nom.uz\n  https://www.nom.uz\n\n" +
  `Bir xabarda ${MAX_NAMES} tagacha nom yuborish mumkin (probel yoki vergul bilan).\n` +
  "Faqat .uz tekshiriladi (.com, .org, .asia va boshqalar emas).";

async function tg(method, body = {}) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(70000),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`${method}: ${json.description}`);
  return json.result;
}

function formatResult(domain, r) {
  if (r.status === "free") return `✅ ${domain} — bo'sh, ro'yxatdan o'tkazish mumkin`;
  if (r.status === "unavailable") return `⛔ ${domain} — ro'yxatdan o'tkazib bo'lmaydi (taqiqlangan/zahiralangan)`;
  const details = [r.state && `holati: ${r.state}`, r.expires && r.expires !== "-" && `muddati: ${r.expires}`]
    .filter(Boolean)
    .join(", ");
  return `❌ ${domain} — band${details ? ` (${details})` : ""}`;
}

async function answer(text) {
  const command = text.match(/^\/(\w+)(@\w+)?/);
  if (command) return command[1] === "start" || command[1] === "help" ? HELP : `Noma'lum buyruq.\n\n${HELP}`;

  const tokens = [...new Set(text.split(/[\s,;]+/).filter(Boolean))];
  if (!tokens.length) return HELP;

  const lines = [];
  for (const token of tokens.slice(0, MAX_NAMES)) {
    const { name, error } = parseName(token);
    if (error) {
      lines.push(`⚠️ ${token.slice(0, 64)} — ${error}`);
      continue;
    }
    const domain = `${name}.uz`;
    try {
      lines.push(formatResult(domain, await checkDomain(name)));
    } catch (e) {
      console.error(`[ERROR] ${domain}: ${e.message}`);
      lines.push(`⚠️ ${domain} — tekshirib bo'lmadi, birozdan keyin qayta urinib ko'ring`);
    }
  }
  if (tokens.length > MAX_NAMES) lines.push(`\nFaqat birinchi ${MAX_NAMES} ta nom tekshirildi.`);
  return lines.join("\n");
}

async function handle(msg) {
  const text = msg.text ? await answer(msg.text) : HELP; // stickers, photos, voice etc.
  await tg("sendMessage", { chat_id: msg.chat.id, text, reply_to_message_id: msg.message_id, allow_sending_without_reply: true });
}

async function main() {
  await tg("deleteWebhook"); // getUpdates fails with 409 while a webhook is set
  const me = await tg("getMe");
  console.log(`@${me.username} ishga tushdi`);

  let offset = 0;
  for (;;) {
    try {
      const updates = await tg("getUpdates", { offset, timeout: 50, allowed_updates: ["message"] });
      for (const u of updates) {
        offset = u.update_id + 1;
        if (u.message) handle(u.message).catch((e) => console.error(e.message));
      }
    } catch (e) {
      console.error(e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
