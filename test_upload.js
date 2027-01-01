const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  console.log('Launching browser...');
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });

  console.log('Navigating to http://localhost:3000...');
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });

  console.log('Adding a blank screen...');
  await page.click('text=New Screen');
  await new Promise(r => setTimeout(r, )); // Wait for screen to appear

  console.log('Opening Screen Editor...');
  // We can hover over the screen card and click edit, but it might be easier to just dispatch an event or click the card.
  // The screen card has text "New Screen".
  // Let's find the card and click the Edit button.
  await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.group'));
    if(cards.length > 0) {
      const editBtn = cards[0].querySelectorAll('button')[1]; // Maximize, Edit, Delete
      if(editBtn) editBtn.click();
    }
  });

  await new Promise(r => setTimeout(r, ));
  
  console.log('Intercepting file chooser...');
  const [fileChooser] = await Promise.all([
    page.waitForFileChooser(),
    page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const uploadBtn = buttons.find(b => b.textContent.includes('Upload Image'));
      if(uploadBtn) uploadBtn.click();
    }),
  ]);

  console.log('Uploading test.png...');
  await fileChooser.accept(['test.png']);

  console.log('Waiting for AI edit to complete...');
  // Wait until the "Apply with AI" button is no longer disabled or "Apply Changes" appears
  await page.waitForFunction(() => {
    const text = document.body.innerText;
    return text.includes('Apply Changes') || text.includes('Preview — New Version');
  }, { timeout: 30000 });

  console.log('Applying changes...');
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const applyBtn = buttons.find(b => b.textContent.includes('Apply Changes'));
    if(applyBtn) applyBtn.click();
  });

  await new Promise(r => setTimeout(r, ));

  console.log('Closing Screen Editor...');
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, ));

  console.log('Opening Preview Modal...');
  await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.group'));
    if(cards.length > 0) {
      const previewBtn = cards[0].querySelectorAll('button')[0]; // Maximize, Edit, Delete
      if(previewBtn) previewBtn.click();
    }
  });

  await new Promise(r => setTimeout(r, )); // Wait for modal and iframe to load

  console.log('Taking screenshot...');
  await page.screenshot({ path: 'preview_test_result.png' });

  await browser.close();
  console.log('Done! Screenshot saved as preview_test_result.png');
})();
