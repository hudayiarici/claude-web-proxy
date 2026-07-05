const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

async function launchBrowser(profileName) {
  // Öncelik: açıkça verilen profil > CLAUDE_PROFILE env > varsayılan
  const resolvedProfile = profileName || process.env.CLAUDE_PROFILE || 'claude_user_data';
  const userDataDir = path.join(__dirname, resolvedProfile);
  
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  console.log(`🚀 Launching browser with profile at: ${userDataDir}`);

  try {
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: { width: 1280, height: 720 },
      args: [
        '--no-sandbox', 
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--use-fake-ui-for-media-stream',
        '--disable-infobars'
      ],
      ignoreDefaultArgs: ['--enable-automation'], // Otomasyon bayrağını gizle
      slowMo: 50 
    });

    const page = await context.newPage();
    
    // Tarayıcı loglarını artık terminale basmıyoruz (tespit riskini azaltmak için)
    // page.on('console', msg => console.log(`🌐 BROWSER: ${msg.text()}`));

    console.log('🌐 Navigating to Claude.ai...');
    await page.goto('https://claude.ai/new');

    console.log('⏳ Waiting for chat interface...');
    await page.waitForSelector('div[contenteditable="true"]', { timeout: 120000 }); 
    console.log('✅ Chat interface detected!');

    return { context, page };
  } catch (error) {
    console.error('❌ Browser launch error:', error);
    throw error;
  }
}

module.exports = { launchBrowser };
