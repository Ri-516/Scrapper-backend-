// server.js
const puppeteer = require("puppeteer");
const xlsx = require("xlsx");
const fs = require("fs");
const cron = require("node-cron");

const url =
  "https://www.cashify.in/buy-refurbished-mobile-phones/best-selling-phones";
const fileName = "cashify_phones.xlsx"; // one file, many sheets

async function scrapePhones() {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: "new", // ✅ run headless so it closes automatically
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    // Block unnecessary resources
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      if (["stylesheet", "font"].includes(req.resourceType())) {
        req.abort();
      } else {
        req.continue();
      }
    });

    console.log("⏳ Navigating to Cashify page...");
    await page.goto(url, {
      waitUntil: "networkidle2",
      timeout: 120000,
    });

    console.log("⏳ Waiting for products...");
    await page.waitForSelector('div[data-testid="product-card"]', {
      timeout: 60000,
    });

    // 🔽 Scroll until no more products load
    let prevHeight;
    while (true) {
      prevHeight = await page.evaluate("document.body.scrollHeight");
      await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");
      await page.waitForTimeout(2000);
      const newHeight = await page.evaluate("document.body.scrollHeight");
      if (newHeight === prevHeight) break;
    }

    // ⏳ Extra wait to allow lazy-loaded products to appear
    await page.waitForTimeout(5000);
    console.log("✅ Finished scrolling, all products should be loaded.");

    // 📦 Extract phone data
    const phones = await page.evaluate(() => {
      const cards = document.querySelectorAll('div[data-testid="product-card"]');
      return Array.from(cards).map((card) => {
        const name = card.querySelector("h2")?.innerText.trim() || "";
        const price = card.querySelector("h4")?.innerText.trim() || "";

        const specs = Array.from(card.querySelectorAll("li"))
          .map((li) => li.innerText.trim())
          .join(", ");

        const image = card.querySelector("img")?.src || "";
        const link = card.querySelector("a")?.href || "";

        let storage = "";
        let ram = "";
        specs.split(",").forEach((spec) => {
          if (/ram/i.test(spec)) ram = spec;
          else if (/gb/i.test(spec)) storage = spec;
        });

        return { name, price, storage, ram, image, link };
      });
    });

    console.log(`✅ Extracted ${phones.length} phones`);
    return phones;
  } catch (err) {
    console.error("❌ Scraping failed:", err);
    return [];
  } finally {
    if (browser) await browser.close(); // ✅ close browser after scrape
  }
}

async function scrapeData() {
  const phones = await scrapePhones();
  if (!phones.length) {
    console.log("⚠ No phones scraped, keeping previous data.");
    return;
  }

  // 📊 Load existing workbook or create new
  let workbook;
  if (fs.existsSync(fileName)) {
    workbook = xlsx.readFile(fileName);
  } else {
    workbook = xlsx.utils.book_new();
  }

  // 🗓️ Sheet name = today's date
  const sheetName = new Date().toISOString().split("T")[0];

  // If sheet already exists for today, delete it before adding fresh data
  if (workbook.SheetNames.includes(sheetName)) {
    delete workbook.Sheets[sheetName];
    workbook.SheetNames = workbook.SheetNames.filter((n) => n !== sheetName);
  }

  // Add fresh sheet with fixed column order ✅
  const worksheet = xlsx.utils.json_to_sheet(phones, {
    header: ["name", "price", "storage", "ram", "image", "link"],
  });
  xlsx.utils.book_append_sheet(workbook, worksheet, sheetName);

  // Save workbook
  xlsx.writeFile(workbook, fileName);
  console.log(`📁 Data saved to ${fileName} (sheet: ${sheetName})`);
}

// ✅ Schedule scraping daily at 10 AM only
cron.schedule("0 10 * * *", () => {
  console.log("⏰ Running daily scraping job at 10AM...");
  scrapeData();
});
