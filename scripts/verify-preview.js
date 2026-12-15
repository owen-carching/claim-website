const puppeteer = require("puppeteer-core");

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function verifyPreviewAndActions() {
  console.log("=== VERIFYING EVIDENCE PREVIEW MODAL & ACTIONS ===");
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--window-size=1280,800"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  try {
    await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded", timeout: 15000 });
    await page.waitForSelector("button[data-testid='preview-evidence-btn']", { timeout: 10000 });

    const previewBtn = await page.$("button[data-testid='preview-evidence-btn']");
    console.log("1. Clicking evidence preview button...");
    await previewBtn.click();
    await new Promise((r) => setTimeout(r, 1000));

    // Verify preview modal is open
    const modalHeader = await page.$eval("h3", (el) => el.textContent);
    console.log(`✓ Evidence Preview Modal opened: "${modalHeader}"`);

    // Verify modal elements
    const modalText = await page.evaluate(() => document.body.innerText);
    if (!modalText.includes("Official Malaysian Business Claim Evidence")) {
      throw new Error("Preview modal footer or content not found");
    }
    console.log("✓ Modal text and document viewer confirmed.");

    console.log("=== PREVIEW MODAL VERIFIED SUCCESSFULLY! ===");
  } catch (err) {
    console.error("Preview verification failed:", err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

verifyPreviewAndActions();

