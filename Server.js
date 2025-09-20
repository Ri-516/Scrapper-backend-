const express = require("express");
const cors = require("cors");
const axios = require("axios");
const cheerio = require("cheerio");
const XLSX = require("xlsx");
const cron = require("node-cron");
const path = require("path");

const app = express();
app.use(cors());

const PORT = 5000;

// Scraping function
async function scrapePhones() {
  try {
    const { data } = await axios.get(
      "https://www.cashify.in/buy-refurbished-mobile-phones/best-selling-phones"
    );
    const $ = cheerio.load(data);

    let phones = [];

    $(".product-box").each((i, el) => {
      const name = $(el).find(".product-title").text().trim();
      const price = $(el).find(".price").text().trim();
      const ramStorage = $(el).find(".product-specification").text().trim();
      const condition = $(el).find(".refurbished-condition").text().trim();
      const discount = $(el).find(".discount").text().trim();
      const rating = $(el).find(".rating").text().trim();
      const reviews = $(el).find(".reviews").text().trim();
      const emi = $(el).find(".emi-options").text().trim();
      const image = $(el).find("img").attr("src");

      phones.push({
        name,
        price,
        ramStorage,
        condition,
        discount,
        rating,
        reviews,
        emi,
        image,
      });
    });

    // Save to Excel
    const ws = XLSX.utils.json_to_sheet(phones);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Phones");
    XLSX.writeFile(wb, path.join(__dirname, "phones.xlsx"));

    console.log("✅ Scraped & saved to phones.xlsx");
    return phones;
  } catch (err) {
    console.error("❌ Scraping failed:", err.message);
    return [];
  }
}

// API endpoint for frontend
app.get("/phones", async (req, res) => {
  const phones = await scrapePhones();
  res.json(phones);
});

// Allow downloading Excel file
app.use(express.static(__dirname));

// Schedule scraping daily at 10 AM
cron.schedule("0 10 * * *", scrapePhones);

app.listen(PORT, () => {
  console.log(`✅ Backend running at http://localhost:${PORT}`);
});
