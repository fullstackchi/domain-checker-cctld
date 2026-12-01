const net = require("net");

const WHOIS_HOST = "whois.cctld.uz"; // official .uz WHOIS (IANA); cctld.uz web page now sits behind a JS browser check
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

// Turns whatever the user typed ("Nom", "nom.uz", "https://www.nom.uz/page", "@nom") into
// the bare second-level name ("nom"), or returns { error } with a message for the user.
function parseName(input) {
  let s = String(input).trim().toLowerCase();
  s = s.replace(/^[^\p{L}\p{N}-]+|[^\p{L}\p{N}-]+$/gu, ""); // quotes, brackets, trailing "/", "!"; keep "-" so "-nom" is rejected, not silently fixed
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // http://, https://
  s = s.split(/[/?#]/)[0]; // path, query, fragment
  s = s.replace(/^.*@/, ""); // "@nom", "user@nom.uz"
  s = s.replace(/:\d*$/, ""); // port
  s = s.replace(/\.+$/, ""); // trailing dot
  s = s.replace(/^www\./, "");

  if (!s) return { error: "Bo'sh nom" };
  if (/[^\x00-\x7f]/.test(s)) {
    return { error: "Faqat lotin harflari (a-z), raqamlar va \"-\" ishlatiladi" };
  }

  const labels = s.split(".");
  if (labels.length > 1) {
    if (labels[labels.length - 1] !== "uz") {
      return { error: `Faqat .uz domenlari tekshiriladi (.${labels[labels.length - 1]} emas)` };
    }
    labels.pop();
    if (labels.length !== 1) return { error: "Faqat nom.uz ko'rinishidagi domen tekshiriladi" };
  }

  const name = labels[0];
  if (!LABEL.test(name)) {
    return {
      error:
        "Noto'g'ri nom: faqat a-z, 0-9 va \"-\" (boshida/oxirida emas), ko'pi bilan 63 belgi",
    };
  }
  if (name.slice(2, 4) === "--") return { error: "3-4 o'rinda \"--\" bo'lishi mumkin emas" };
  return { name };
}

function whois(query, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let data = "";
    const socket = net.connect(43, WHOIS_HOST, () => socket.write(`${query}\r\n`));
    socket.setEncoding("utf8");
    socket.setTimeout(timeoutMs, () => socket.destroy(new Error("WHOIS timeout")));
    socket.on("data", (chunk) => (data += chunk));
    socket.on("end", () => resolve(data));
    socket.on("error", reject);
  });
}

// status: "free" | "taken" | "unavailable" (reserved/forbidden by registry). Throws on unknown reply.
async function checkDomain(name) {
  const reply = await whois(`${name}.uz`);
  if (/not found in database/i.test(reply)) return { status: "free" };
  if (/not available for registration/i.test(reply)) return { status: "unavailable" };
  if (/Domain Name:/i.test(reply)) {
    return {
      status: "taken",
      state: (reply.match(/Status:\s*(\S+)/) || [])[1],
      expires: (reply.match(/Expiration Date:\s*(\S+)/) || [])[1],
    };
  }
  throw new Error("WHOIS javobi tushunarsiz");
}

module.exports = { parseName, checkDomain };
