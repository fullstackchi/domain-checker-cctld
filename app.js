require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parseName, checkDomain } = require("./utils/domain");

const listPath = path.join(__dirname, "list.txt");
const outputDir = path.join(__dirname, "output");
const freePath = path.join(outputDir, "free.txt");
const takenPath = path.join(outputDir, "taken.txt");
const forbiddenPath = path.join(outputDir, "forbidden.txt");

// Ensure output dir exists
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Helper to get existing domains from files
function getExistingDomains(filePath) {
  if (!fs.existsSync(filePath)) return new Set();
  const content = fs.readFileSync(filePath, "utf-8");
  // Extract domain from lines like "domain.uz" or "domain.uz (Error...)"
  return new Set(
    content
      .split("\n")
      .map((l) => l.split(" ")[0].trim())
      .filter(Boolean),
  );
}

// Load already scanned domains to avoid duplicates/re-scanning
const scannedDomains = new Set([
  ...getExistingDomains(freePath),
  ...getExistingDomains(takenPath),
  ...getExistingDomains(forbiddenPath),
]);

console.log(`Found ${scannedDomains.size} already scanned domains.`);

async function checkAndSave(domain) {
  if (!domain) return;
  const { name, error } = parseName(domain);
  if (error) {
    console.log(`[INVALID] ${domain} - ${error}`);
    fs.appendFileSync(forbiddenPath, `${domain} (Error: ${error})\n`);
    return;
  }

  try {
    const { status } = await checkDomain(name);
    const label = { free: "FREE", taken: "TAKEN", unavailable: "FORBIDDEN/OTHER" }[status];
    const file = { free: freePath, taken: takenPath, unavailable: forbiddenPath }[status];
    console.log(`[${label}] ${name}.uz`);
    fs.appendFileSync(file, `${name}.uz\n`);
  } catch (error) {
    console.error(`[ERROR] ${name}.uz - ${error.message}`);
    fs.appendFileSync(forbiddenPath, `${name}.uz (Error: ${error.message})\n`);
  }
}

async function main() {
  try {
    const fileContent = fs.readFileSync(listPath, "utf-8");
    // Filter empty lines
    const domains = fileContent
      .split("\n")
      .map((d) => d.trim())
      .filter((d) => d && !d.startsWith("#")) // Allow comments
      .filter((d) => {
        const clean = d.replace(/\.uz$/i, "");
        return !scannedDomains.has(`${clean}.uz`);
      });

    console.log(`Starting scan for ${domains.length} domains...`);

    // Concurrency limit - adjustable
    const CONCURRENCY_LIMIT = 5;
    const chunks = [];

    // Process in batches
    for (let i = 0; i < domains.length; i += CONCURRENCY_LIMIT) {
      const chunk = domains.slice(i, i + CONCURRENCY_LIMIT);
      const promises = chunk.map(async (domain) => {
        const cleanDomain = domain.replace(/\.uz$/i, "");
        await checkAndSave(cleanDomain);
        // Minimal delay to prevent instant flooding
        const delay = Math.floor(Math.random() * 200) + 100;
        return new Promise((r) => setTimeout(r, delay));
      });

      await Promise.all(promises);
      console.log(
        `Processed ${Math.min(i + CONCURRENCY_LIMIT, domains.length)} / ${domains.length} domains...`,
      );
    }

    console.log("Scan complete.");
  } catch (err) {
    console.error("Error in main execution:", err);
  }
}

main();
