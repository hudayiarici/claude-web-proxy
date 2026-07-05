const { chromium } = require('playwright');

async function test() {
  console.log('🚀 Attempting to launch browser...');
  try {
    const browser = await chromium.launch({ 
      headless: false,
      args: ['--no-sandbox'] 
    });
    console.log('✅ Browser launched!');
    const page = await browser.newPage();
    console.log('🌐 Navigating to google.com...');
    await page.goto('https://google.com');
    console.log('✅ Navigation successful! Keeping browser open for 10 seconds...');
    await new Promise(resolve => setTimeout(resolve, 10000));
    await browser.close();
    console.log('👋 Browser closed.');
  } catch (error) {
    console.error('❌ Browser launch failed:', error);
  }
}

test();
