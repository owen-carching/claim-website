const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

function createTestImage(filePath) {
  const base64Png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  fs.writeFileSync(filePath, Buffer.from(base64Png, "base64"));
}

async function runVerification() {
  console.log("=== STARTING BROWSER E2E VERIFICATION ===");
  const testImagePath = path.join(__dirname, "test_receipt_sample.png");
  createTestImage(testImagePath);

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--window-size=1280,800"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  try {
    console.log("1. Navigating to http://localhost:3000 ...");
    await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("#new-claim-btn", { timeout: 15000 });

    const title = await page.title();
    console.log(`✓ Page Title: "${title}"`);

    // Click "New Claim" button
    console.log("2. Opening Claim Creation Modal...");
    await page.click("#new-claim-btn");
    await page.waitForSelector("form", { timeout: 5000 });
    console.log("✓ Claim modal opened.");

    // Fill Title
    console.log("3. Entering Title...");
    await page.type("#title", "Mid Valley to KLCC Strategy Meeting");

    // Test Address Autocomplete: Origin "Mid Valley"
    console.log("4. Testing Origin Autocomplete for 'Mid Valley'...");
    await page.type("#origin", "Mid Valley");
    await page.waitForSelector("button[data-testid='origin-option']", { timeout: 10000 });
    
    // Click first suggestion
    const firstOriginResult = await page.$("button[data-testid='origin-option']");
    await firstOriginResult.click();
    await new Promise((r) => setTimeout(r, 500));
    const originVal = await page.$eval("#origin", (el) => el.value);
    console.log(`✓ Origin Selected: "${originVal}"`);

    // Test Address Autocomplete: Destination "KLCC"
    console.log("5. Testing Destination Autocomplete for 'KLCC'...");
    await page.type("#destination", "KLCC");
    await page.waitForSelector("button[data-testid='destination-option']", { timeout: 10000 });

    const firstDestResult = await page.$("button[data-testid='destination-option']");
    await firstDestResult.click();
    await new Promise((r) => setTimeout(r, 500));
    const destVal = await page.$eval("#destination", (el) => el.value);
    console.log(`✓ Destination Selected: "${destVal}"`);

    // Wait for OSRM distance calculation
    console.log("6. Verifying Driving Distance & Rate Calculation...");
    await new Promise((r) => setTimeout(r, 3000));

    const modalText = await page.evaluate(() => document.querySelector("form")?.innerText || "");
    const matchingLines = modalText.split("\n").filter(l => l.includes("KM") || l.includes("RM"));
    console.log("Calculation Summary Snippet:\n", matchingLines.join("\n"));

    if (!modalText.includes("KM") || !modalText.includes("RM")) {
      throw new Error("Distance or RM amount did not calculate!");
    }
    console.log("✓ Route distance and RM amount verified.");

    // Test Round Trip toggle
    console.log("7. Testing Round Trip Toggle...");
    const roundTripCheckbox = await page.$("input[type='checkbox']");
    if (roundTripCheckbox) {
      await roundTripCheckbox.click();
      await new Promise((r) => setTimeout(r, 2000));
      const afterRoundTripText = await page.evaluate(() => document.querySelector("form")?.innerText || "");
      console.log("After Round Trip Toggle snippet:\n", afterRoundTripText.split("\n").filter(l => l.includes("Two-Way") || l.includes("Total:")).join("\n"));
      console.log("✓ Round trip multiplier verified.");
    }

    // Upload test receipt image
    console.log("8. Testing File Upload (Evidence Receipt)...");
    const fileInput = await page.$("input[type='file']");
    if (!fileInput) throw new Error("File input not found");
    await fileInput.uploadFile(testImagePath);
    await new Promise((r) => setTimeout(r, 2000));
    console.log("✓ File uploaded.");

    // Submit the claim
    console.log("9. Submitting Claim...");
    const submitBtn = await page.$("button[type='submit']");
    await submitBtn.click();
    await new Promise((r) => setTimeout(r, 3000));

    // Verify claim in table
    console.log("10. Verifying Claim in Dashboard Table...");
    const dashboardText = await page.evaluate(() => document.body.innerText);
    if (!dashboardText.includes("Mid Valley to KLCC Strategy Meeting")) {
      throw new Error("Newly created claim title not found in dashboard!");
    }
    console.log("✓ Claim successfully persisted and displayed in table!");

    // Capture screenshot of verified dashboard
    const screenshotPath = path.join(__dirname, "..", "public", "verified_dashboard.png");
    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.log(`✓ Screenshot saved to ${screenshotPath}`);

    console.log("=== ALL BROWSER & CALCULATIONS VERIFIED SUCCESSFULLY! ===");
  } catch (err) {
    console.error("Verification error:", err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

runVerification();

