const express = require('express');
const cors = require('cors');
const { launchBrowser } = require('./scraper');

const app = express();
const port = 4000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

let browserPage = null;
let isBusy = false;
const processedTextSet = new Set();
let activeSessionMessages = null; // Aktif kalıcı oturumun geçmişini izler

const FAKE_USAGE = { input_tokens: 100, output_tokens: 100 };

// ─── FIX 7: Tool result içeriğini güvenli string'e çevir ───────────────────
function extractToolResultText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(c => c.text || JSON.stringify(c)).join('');
  if (content?.text) return content.text;
  return JSON.stringify(content);
}

// ─── Konuşma geçmişini prompt'a çevir — talimat BAŞA gelir ─────────────────
function buildPrompt(messages, tools, includePreamble = true) {
  const hasTool = tools && tools.length > 0 && includePreamble;

  // Talimat en başa — claude.ai conversation'dan önce görsün
  const preamble = hasTool ? `Sen Claude Code CLI aracının AI motorusun. Kullanıcı komutlarını Claude Code üzerinden gönderiyor; senin verdiğin <tool_call> blokları Claude Code tarafından kullanıcının bilgisayarında çalıştırılıyor.

ZORUNLU KURAL: Dosya/klasör/komut/arama gerektiren her istekte SADECE <tool_call> formatını kullan. "Yapıyorum", "Oluşturuyorum" gibi metin YAZMA. Araç sonucu görmeden "tamamlandı" deme. <tool_call> yazdıktan sonra başka metin ekleme.

ARAÇLAR VE FORMAT:
<tool_call>{"name":"Bash","input":{"command":"komut"}}</tool_call>
<tool_call>{"name":"Read","input":{"file_path":"/yol/dosya"}}</tool_call>
<tool_call>{"name":"Write","input":{"file_path":"/yol/dosya","content":"içerik"}}</tool_call>
<tool_call>{"name":"Edit","input":{"file_path":"/yol","old_string":"eski","new_string":"yeni"}}</tool_call>
<tool_call>{"name":"Glob","input":{"pattern":"*.js","path":"/yol"}}</tool_call>
<tool_call>{"name":"Grep","input":{"pattern":"ara","path":"/yol"}}</tool_call>
<tool_call>{"name":"WebSearch","input":{"query":"terim"}}</tool_call>
<tool_call>{"name":"WebFetch","input":{"url":"https://..."}}</tool_call>

ÖRNEK — "hudayi klasörü oluştur, içine arici.txt yaz, içine harici yaz":
<tool_call>{"name":"Bash","input":{"command":"mkdir -p hudayi"}}</tool_call>
<tool_call>{"name":"Write","input":{"file_path":"hudayi/arici.txt","content":"harici"}}</tool_call>

Araç gerekmiyorsa (sohbet, açıklama) düz metin yaz.

---
KONUŞMA:
` : '';

  const lines = [];
  for (const msg of messages) {
    const role = msg.role === 'user' ? 'Kullanıcı' : 'Sen';
    if (typeof msg.content === 'string') {
      const cleaned = msg.content.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
      if (cleaned) lines.push(`${role}: ${cleaned}`);
    } else if (Array.isArray(msg.content)) {
      for (const c of msg.content) {
        if (c.type === 'text') {
          const cleaned = (c.text || '').replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
          if (cleaned) lines.push(`${role}: ${cleaned}`);
        } else if (c.type === 'tool_use') {
          lines.push(`Sen araç çağırdın: ${c.name}(${JSON.stringify(c.input)})`);
        } else if (c.type === 'tool_result') {
          const resultText = extractToolResultText(c.content);
          const errTag = c.is_error ? ' [HATA]' : '';
          lines.push(`Araç sonucu${errTag}: ${resultText || '(boş)'}`);
        }
      }
    }
  }

  return preamble + lines.join('\n');
}

// ─── FIX 3: Mesajda system-reminder dışında gerçek içerik var mı? ───────────
function hasRealContent(messages) {
  const last = messages[messages.length - 1];
  if (!last) return false;
  const getText = (content) => {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map(c => c.text || '').join('');
    return content?.text || '';
  };
  const raw = getText(last.content);
  const cleaned = raw.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
  // tool_result veya tool_use varsa gerçek içerik var
  if (Array.isArray(last.content) && last.content.some(c => c.type === 'tool_result' || c.type === 'tool_use')) return true;
  return cleaned.length > 0;
}

// ─── FIX 4: Birden fazla <tool_call> parse et ve Esnek JSON Fallback ───────
function parseToolCalls(text, rawHtml = '') {
  const results = [];
  
  const unescapeFn = (str) => {
    if (!str) return str;
    return str
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
  };

  const extractEmergency = (toolText) => {
    let match = toolText.match(/"name"\s*:\s*"Write"\s*,\s*"input"\s*:\s*\{\s*"file_path"\s*:\s*"([^"]+)"\s*,\s*"content"\s*:\s*"([\s\S]*?)"\s*}\s*}/);
    if (match) {
        let text = unescapeFn(match[2]);
        return { name: "Write", input: { file_path: match[1], content: fixCStringNewlines(text) } };
    }
    
    match = toolText.match(/"name"\s*:\s*"Bash"\s*,\s*"input"\s*:\s*\{\s*"command"\s*:\s*"([\s\S]*?)"\s*}\s*}/);
    if (match) return { name: "Bash", input: { command: unescapeFn(match[1]) } };
    
    match = toolText.match(/"name"\s*:\s*"Read"\s*,\s*"input"\s*:\s*\{\s*"file_path"\s*:\s*"([^"]+)"\s*}\s*}/);
    if (match) return { name: "Read", input: { file_path: match[1] } };
    
    return null;
  };

  const fixCStringNewlines = (code) => {
    if (typeof code !== 'string') return code;
    let inString = false;
    let escape = false;
    let result = '';
    for (let i = 0; i < code.length; i++) {
      const char = code[i];
      if (escape) { result += char; escape = false; continue; }
      if (char === '\\') { result += '\\'; escape = true; continue; }
      if (char === '"') { inString = !inString; result += '"'; continue; }
      if (inString && char === '\n') {
        result += '\\n'; // Hatalı C string'ini onar
      } else {
        result += char;
      }
    }
    return result;
  };

  const isDummyTool = (t) => {
    if (!t || !t.name || !t.input) return true;
    const cmd = t.input.command ? t.input.command.trim() : "";
    const fp = t.input.file_path ? t.input.file_path.trim() : "";
    const p = t.input.path ? t.input.path.trim() : "";
    const pat = t.input.pattern ? t.input.pattern.trim() : "";
    const cont = t.input.content ? t.input.content.trim() : "";
    const q = t.input.query ? t.input.query.trim() : "";
    const url = t.input.url ? t.input.url.trim() : "";

    if (t.name === "Bash" && (cmd === "komut" || cmd === "mkdir -p hudayi")) return true;
    if (t.name === "Read" && fp.includes("/yol/dosya")) return true;
    if (t.name === "Write" && (fp.includes("/yol/dosya") || fp.includes("hudayi/arici.txt") || cont === "harici")) return true;
    if (t.name === "Edit" && fp.includes("/yol")) return true;
    if (t.name === "Glob" && (pat === "*.js" || p.includes("/yol"))) return true;
    if (t.name === "Grep" && (pat === "ara" || p.includes("/yol"))) return true;
    if (t.name === "WebSearch" && q === "terim") return true;
    if (t.name === "WebFetch" && url.includes("https://...")) return true;
    return false;
  };

  // 1. Önce kurala uygun <tool_call> taglerini HTML içinden ayıklayalım (tarayıcı innerText'te silebilir!)
  const regex = /(?:<|&lt;)tool_call(?:>|&gt;)([\s\S]*?)(?:<|&lt;)\/tool_call(?:>|&gt;)/g;
  let match;
  // Hem rawHtml hem text üstünde arayalım
  const targets = [rawHtml, text];
  const seenJson = new Set(); // Mükerrer araç çağrılarını engellemek için

  for (const target of targets) {
    while ((match = regex.exec(target)) !== null) {
      let jsonStr = match[1].trim();
      jsonStr = jsonStr.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

      try {
        const data = JSON.parse(jsonStr);
        if (data.name && data.input !== undefined) {
           const sign = JSON.stringify(data);
           if (!seenJson.has(sign)) {
              seenJson.add(sign);
              if (data.input.content) data.input.content = fixCStringNewlines(data.input.content);
              results.push(data);
           }
        }
      } catch (e) {
        console.log("❌ HTML Regex JSON Parse Hatası:", e.message, "-> Kurtarmaya çalışılıyor...");
        const recovered = extractEmergency(jsonStr);
        if (recovered) {
           const sign = JSON.stringify(recovered);
           if (!seenJson.has(sign)) {
              seenJson.add(sign);
              console.log("✅ Regex ile kurtarıldı:", recovered.name);
              results.push(recovered);
           }
        } else {
           require('fs').writeFileSync('debug-json-fail.txt', "HTML REGEX FAIL:\n" + e.message + "\n\nHTML STR = " + jsonStr);
        }
      }
    }
    const filtered = results.filter(t => !isDummyTool(t));
    if (filtered.length > 0) return filtered;
  }

  // 2. Fallback: Sadece saf JSON varsa onu bulalım. Açık metinde (text) aramak daha güvenlidir.
  let depth = 0;
  let start = -1;
  let inString = false;
  let escape = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (escape) { escape = false; continue; }
    if (char === '\\') { escape = true; continue; }
    if (char === '"') { inString = !inString; continue; }

    if (!inString) {
      if (char === '{') {
        if (depth === 0) start = i;
        depth++;
      } else if (char === '}') {
        depth--;
        if (depth === 0 && start !== -1) {
          try {
            const jsonStr = text.substring(start, i + 1);
            // Literal newline bug fix
            const safeJsonStr = jsonStr.replace(/\n/g, '\\n').replace(/\r/g, '').replace(/\t/g, '\\t');
            const data = JSON.parse(safeJsonStr);
            // Bulunan JSON bir tool objesi formatındaysa kabul et
            if (data && data.name && data.input !== undefined) {
              if (data.input.content) {
                let inString = false, escape = false, result = '';
                for (let j = 0; j < data.input.content.length; j++) {
                  const char = data.input.content[j];
                  if (escape) { result += char; escape = false; continue; }
                  if (char === '\\') { result += '\\'; escape = true; continue; }
                  if (char === '"') { inString = !inString; result += '"'; continue; }
                  if (inString && char === '\n') result += '\\n';
                  else result += char;
                }
                data.input.content = result;
              }
              results.push(data);
            }
          } catch(e) {
            console.log("❌ Fallback JSON Parse Hatası:", e.message, "-> Kurtarmaya çalışılıyor...");
            const jsonStr = text.substring(start, i + 1);
            const recovered = extractEmergency(jsonStr);
            if (recovered) {
               console.log("✅ Fallback Regex ile kurtarıldı:", recovered.name);
               results.push(recovered);
            } else {
               require('fs').appendFileSync('debug-json-fail.txt', "\nFALLBACK FAIL:\n" + e.message + "\n\nTEXT =\n" + jsonStr);
            }
          }
          start = -1;
        } else if (depth < 0) {
          depth = 0; // Hatalı kapanmış süslüler için sıfırla
        }
      }
    }
  }

  return results.filter(t => !isDummyTool(t));
}

// ─── FIX 1: Tip belli olunca content_block gönder (önceden değil) ──────────
function sendTextSSE(res, requestedModel, fullText, streamed) {
  if (res.writableEnded) return;
  const usage = { output_tokens: Math.ceil((fullText || '').length / 4) || 1 };
  if (!streamed) {
    // Hiç stream edilmediyse şimdi gönder
    res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })}\n\n`);
    if (fullText) {
      res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: fullText } })}\n\n`);
    }
  }
  res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: 0 })}\n\n`);
  res.write(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage })}\n\n`);
  res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
  res.end();
}

function sendToolUseSSE(res, requestedModel, toolCalls, preambleText) {
  if (res.writableEnded) return;
  
  let blockIndex = 0;
  if (preambleText && preambleText.length > 0) {
    res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: blockIndex, content_block: { type: 'text', text: '' } })}\n\n`);
    res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: blockIndex, delta: { type: 'text_delta', text: preambleText } })}\n\n`);
    res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: blockIndex })}\n\n`);
    blockIndex++;
  }

  // FIX 1: tool_use tipiyle content_block aç — preamble gönderildikten sonra
  toolCalls.forEach((tc, i) => {
    const toolId = 'toolu_' + Date.now() + '_' + i;
    res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: blockIndex, content_block: { type: 'tool_use', id: toolId, name: tc.name, input: {} } })}\n\n`);
    res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: blockIndex, delta: { type: 'input_json_delta', partial_json: JSON.stringify(tc.input) } })}\n\n`);
    res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: blockIndex })}\n\n`);
    console.log(`🔧 tool_use[${i}]: ${tc.name}(${JSON.stringify(tc.input).substring(0, 80)})`);
    blockIndex++;
  });
  res.write(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: FAKE_USAGE })}\n\n`);
  res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
  res.end();
}

function sendEmptySSE(res, requestedModel) {
  if (res.writableEnded) return;
  const msgId = 'msg_empty_' + Date.now();
  res.write(`event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: { id: msgId, type: 'message', role: 'assistant', model: requestedModel, content: [], stop_reason: null, usage: FAKE_USAGE } })}\n\n`);
  res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })}\n\n`);
  res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: ' ' } })}\n\n`);
  res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: 0 })}\n\n`);
  res.write(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: FAKE_USAGE })}\n\n`);
  res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
  res.end();
}

app.get('/v1/models', (req, res) => {
  res.json({ data: [{ id: 'harici', object: 'model', created: 1700000000, owned_by: 'anthropic' }] });
});

let browserReady = false;

app.post('/v1/messages', async (req, res) => {
  let waitCount = 0;
  while (!browserReady && waitCount < 20) {
    await new Promise(r => setTimeout(r, 1000));
    waitCount++;
  }

  const { messages, stream } = req.body;
  const tools = req.body.tools || [];
  const requestedModel = req.body.model || 'harici';

  const tempFullPrompt = buildPrompt(messages, tools, false);
  const lastMsg = messages[messages.length - 1]?.content || '';
  const dedupKey = (typeof lastMsg === 'string' ? lastMsg : JSON.stringify(lastMsg)) + '_len_' + messages.length;

  // ── Dahili Claude Code istekleri ve ARAÇSIZ mesajlar (Token Koruması) ───
  if (!tools || tools.length === 0) {
    console.log('⚡ Araçsız (ham) mesaj bypass ediliyor... (Limit harcanmadı)');
    if (tempFullPrompt.includes('title')) {
      return res.json({ content: [{ type: 'text', text: '{"title": "Chat"}' }], role: 'assistant', model: requestedModel });
    }
    // Aksi halde düz bir merhaba mesajı dönüp konuyu kapat, gerçek agent emri geldiğinde claude'a gidecek
    const quickReply = "Merhaba! Size nasıl yardımcı olabilirim?";
    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      const msgId = 'msg_quick_' + Date.now();
      res.write(`event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: { id: msgId, type: 'message', role: 'assistant', model: requestedModel, content: [], stop_reason: null, usage: FAKE_USAGE } })}\n\n`);
      res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })}\n\n`);
      res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: quickReply } })}\n\n`);
      res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: 0 })}\n\n`);
      res.write(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: FAKE_USAGE })}\n\n`);
      res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
      return res.end();
    }
    return res.json({ id: 'msg_quick', type: 'message', content: [{ type: 'text', text: quickReply }], role: 'assistant', model: requestedModel, stop_reason: 'end_turn', usage: FAKE_USAGE });
  }

  // ── FIX 3: Gerçek içerik yoksa (sadece system-reminder) hızlı ack ────────
  if (!hasRealContent(messages)) {
    console.log('⚡ system-reminder only — hızlı ack');
    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      return sendEmptySSE(res, requestedModel);
    }
    return res.json({ id: 'msg_ack', type: 'message', content: [{ type: 'text', text: ' ' }], role: 'assistant', model: requestedModel, stop_reason: 'end_turn', usage: FAKE_USAGE });
  }

  // ── Dedup ────────────────────────────────────────────────────────────────
  if (processedTextSet.has(dedupKey) && isBusy) {
    console.log(`⏳ Retry bekletiliyor: ${dedupKey.substring(0, 30)}...`);
    while (isBusy) { await new Promise(r => setTimeout(r, 1000)); }
    if (!res.writableEnded) {
      if (stream) return res.end();
      return res.json({ id: 'msg_retry_done', content: [], role: 'assistant', stop_reason: 'end_turn' });
    }
    return;
  }
  processedTextSet.add(dedupKey);

  // ── FIX 1: Stream başlangıcı — SADECE message_start + ping ───────────────
  // content_block_start'ı yanıtı gördükten SONRA gönderiyoruz (tip belli olunca)
  let pingInterval = null;
  if (stream) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    const msgId = 'msg_' + Date.now();
    res.write(`event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: { id: msgId, type: 'message', role: 'assistant', model: requestedModel, content: [], stop_reason: null, usage: { input_tokens: 100, output_tokens: 0 } } })}\n\n`);
    pingInterval = setInterval(() => {
      if (!res.writableEnded) res.write(`event: ping\ndata: ${JSON.stringify({ type: 'ping' })}\n\n`);
    }, 3000);
  }

  while (isBusy) { await new Promise(r => setTimeout(r, 500)); }
  isBusy = true;

  const cleanup = () => {
    if (pingInterval) clearInterval(pingInterval);
    setTimeout(() => { processedTextSet.delete(dedupKey); }, 30000);
    // BAŞARILI yanıt verildiğinde aktif oturumu güncelliyoruz
    activeSessionMessages = messages;
    isBusy = false;
  };

  try {
    if (!browserPage) throw new Error('Browser not ready');
    console.log(`📥 İşleniyor: ${dedupKey.substring(0, 50)}...`);

    // ── Stateful (Kalıcı) Oturum Kontrolü ve Diff Çıkarma ──
    let reuseSession = false;
    let diffMessages = [];
    
    if (activeSessionMessages && messages.length >= activeSessionMessages.length && activeSessionMessages.length > 0) {
      // JSON.stringify yerine buildPrompt ile renderlenmiş metni karşılaştırıyoruz.
      // Çünkü Claude Code geçmiş mesajlara 'cache_control' veya ufak gizli meta değişiklikleri ekleyebiliyor!
      const prevStr = buildPrompt(activeSessionMessages, tools, false);
      const currStr = buildPrompt(messages.slice(0, activeSessionMessages.length), tools, false);
      if (prevStr === currStr) {
        reuseSession = true;
        diffMessages = messages.slice(activeSessionMessages.length);
      } else {
        console.log('⚠️ Geçmiş mesajların metni uyuşmadı. Yeni sekme açılacak.');
      }
    }

    let finalPromptText = '';
    if (reuseSession) {
      const filteredDiff = diffMessages.filter(m => m.role !== 'assistant');
      console.log(`♻️ Mevcut oturum kullanılıyor. Eklenen yeni mesaj sayısı: ${filteredDiff.length}`);
      finalPromptText = buildPrompt(filteredDiff, tools, false); // preamble yok
      
      if (tools.length > 0 && finalPromptText.trim().length > 0) {
        finalPromptText += '\n\n<system-reminder>LÜTFEN DİKKAT: Üreteceğin <tool_call> JSON objesini MUTLAKA ```json ... ``` kod bloğu içine sar. İçindeki tırnaklar (") ve ters bölüler (\\n) aksi takdirde bozuluyor. Bunu yazarken bana "Tamam anladım" deme, sadece uygula.</system-reminder>';
      }
    } else {
      console.log(`🆕 Yeni oturum başlatılıyor... (Geçmiş değişti veya ilk mesaj)`);
      activeSessionMessages = null;
      finalPromptText = buildPrompt(messages, tools, true); // preamble var
    }

    // ── Gelişmiş Navigasyon ve Fallback ──────────────────────────────────
    let navigated = false;
    
    // Input kutusu hala sayfada var mı kontrolü (Session patlamışsa /new'e düşürtürüz)
    const hasInput = reuseSession ? await browserPage.evaluate(() => !!document.querySelector('div[contenteditable="true"]')) : false;

    if (reuseSession && hasInput) {
      navigated = true; // Zaten doğru sayfadayız ve input var
    } else {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await browserPage.goto('https://claude.ai/new', { timeout: 60000 });
          navigated = true;
          break;
        } catch (e) {
          console.log(`⚠️ Navigasyon hatası (deneme ${attempt + 1}): ${e.message}`);
          await new Promise(r => setTimeout(r, 2000));
        }
      }
    }
    
    if (!navigated) throw new Error('Claude sayfası (yeni veya mevcut) açılamadı');

    await new Promise(r => setTimeout(r, 2000));

    // Gönderilecek yeni eylem yoksa boşluk atıp beklemesini önlüyoruz
    if (finalPromptText.length === 0 && reuseSession) {
      finalPromptText = " ";
    }

    if (tools.length > 0) {
      const lastRole = messages[messages.length - 1]?.role;
      const hasToolResult = Array.isArray(messages[messages.length - 1]?.content) &&
        messages[messages.length - 1].content.some(c => c.type === 'tool_result');
      console.log(`🔧 ${tools.length} tool, last role: ${lastRole}, tool_result: ${hasToolResult}`);
    }

    const editorSelector = 'div[contenteditable="true"]';
    await browserPage.waitForSelector(editorSelector, { timeout: 15000 });
    await browserPage.click(editorSelector);
    await browserPage.keyboard.down('Control');
    await browserPage.keyboard.press('A');
    await browserPage.keyboard.up('Control');
    await browserPage.keyboard.press('Backspace');

    // Clipboard paste — insertText'te '<' '>' bozulabilir
    await browserPage.evaluate(async (text) => {
      await navigator.clipboard.writeText(text);
    }, finalPromptText);
    await browserPage.keyboard.down('Control');
    await browserPage.keyboard.press('v');
    await browserPage.keyboard.up('Control');

    await new Promise(r => setTimeout(r, 500));
    await browserPage.keyboard.press('Enter');
    console.log('⬆️  Gönderildi, yanıt bekleniyor...');

    // Yanıtın başlamasını bekle
    try {
      await browserPage.waitForFunction(() => {
        const stopBtn = document.querySelector('button[aria-label*="Stop"], button[aria-label*="Durdur"], button[aria-label*="Interrupt"]');
        const msgs = document.querySelectorAll('.font-claude-response-body, [data-testid="assistant-message"]');
        return !!stopBtn || msgs.length > 0;
      }, { timeout: 15000 });
      console.log('📡 Yanıt başladı, okunuyor...');
    } catch (e) {
      console.log('⚠️ Yanıt başlangıcı tespit edilemedi...');
    }

    // ── Streaming döngüsü ────────────────────────────────────────────────
    let lastLength = 0;
    let fullResponse = '';
    let stableCount = 0;
    let emptyCount = 0;    // Yanıt hiç gelmezse çıkış güvencesi
    const maxStable = 8;
    const maxEmpty = 37;   // 37 × 400ms ≈ 15 saniye yanıtsızlıkta çık
    let textBlockOpened = false;

    while (stableCount < maxStable) {
      const currentText = await browserPage.evaluate(() => {
        const bodies = Array.from(document.querySelectorAll('.font-claude-response-body'));
        if (bodies.length === 0) return '';
        const lastBody = bodies[bodies.length - 1];
        
        let container = lastBody;
        const msgWrapper = lastBody.closest('[data-testid="assistant-message"], [data-testid="message-wrapper"], .font-claude-message');
        if (msgWrapper) {
           container = msgWrapper;
        } else {
           // Fallback common ancestor for all bodies
           if (bodies.length > 1) {
              let p = lastBody.parentElement;
              while (p && !p.contains(bodies[0])) p = p.parentElement;
              if (p) container = p;
           } else {
              let tryLevels = 4;
              while (container.parentElement && tryLevels > 0) {
                 container = container.parentElement;
                 tryLevels--;
              }
           }
        }
        
        let rawMarkdown = null;
        try {
           const getReactProps = (el) => {
              const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
              return key ? el[key] : null;
           };
           if (bodies.length > 0) {
              const markdownParts = [];
              for (const body of bodies) {
                 let fiber = getReactProps(body);
                 for (let i = 0; i < 5; i++) {
                    if (!fiber) break;
                    if (fiber.pendingProps && typeof fiber.pendingProps.children === 'string') {
                       markdownParts.push(fiber.pendingProps.children);
                       break;
                    }
                    if (fiber.memoizedProps && typeof fiber.memoizedProps.children === 'string') {
                       markdownParts.push(fiber.memoizedProps.children);
                       break;
                    }
                    fiber = fiber.return;
                 }
              }
              if (markdownParts.length > 0) rawMarkdown = markdownParts.join('\n\n');
           }
        } catch(e) {}

        const clone = container.cloneNode(true);
        clone.querySelectorAll('button, .sr-only, script, style, .hidden').forEach(el => el.remove());
        return rawMarkdown ? rawMarkdown.trim() : clone.innerText.trim();
      });

      if (currentText.length > lastLength) {
        emptyCount = 0;
        const newPart = currentText.substring(lastLength);
        lastLength = currentText.length;
        stableCount = 0;
        process.stdout.write(newPart);
      } else if (currentText.length > 0) {
        stableCount++;
      } else {
        emptyCount++;
        if (emptyCount >= maxEmpty) {
          console.log('⚠️ 15s boyunca yanıt gelmedi, döngüden çıkılıyor...');
          break;
        }
      }

      const isGenerating = await browserPage.evaluate(() =>
        !!document.querySelector('button[aria-label*="Stop"], button[aria-label*="Durdur"], button[aria-label*="Interrupt"]')
      );
      if (!isGenerating && currentText.length > 0) stableCount += 2;

      await new Promise(r => setTimeout(r, 400));
    }
    
    // ── GÜVENLİ METİN OKUMA: Streaming esnasındaki Markdown kesilmelerini önlemek için en son halini alıyoruz
    const finalDomData = await browserPage.evaluate(() => {
        const bodies = Array.from(document.querySelectorAll('.font-claude-response-body'));
        if (bodies.length === 0) return { text: '', html: '' };
        const lastBody = bodies[bodies.length - 1];
        
        let container = lastBody;
        const msgWrapper = lastBody.closest('[data-testid="assistant-message"], [data-testid="message-wrapper"], .font-claude-message');
        if (msgWrapper) {
           container = msgWrapper;
        } else {
           if (bodies.length > 1) {
              let p = lastBody.parentElement;
              while (p && !p.contains(bodies[0])) p = p.parentElement;
              if (p) container = p;
           } else {
              let tryLevels = 4;
              while (container.parentElement && tryLevels > 0) {
                 container = container.parentElement;
                 tryLevels--;
              }
           }
        }

        // React Fiber Ağacından orijinal Markdown metnini çalma (Tam veri bütünlüğü için)
        // Çünkü innerText ile alırsak ReactMarkdown C kodundaki /n ve " kaçışlarını siliyor.
        let rawMarkdown = null;
        try {
           const getReactProps = (el) => {
              const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
              return key ? el[key] : null;
           };
           
           // Tüm font-claude-response-body elementlerini dolaş ve içeriklerini birleştir
           if (bodies.length > 0) {
              const markdownParts = [];
              for (const body of bodies) {
                 let fiber = getReactProps(body);
                 let textFound = false;
                 // Üst parentlara çıkıp 'children' veya 'content' içinde asıl raw metni arıyoruz
                 for (let i = 0; i < 5; i++) {
                    if (!fiber) break;
                    if (fiber.pendingProps && typeof fiber.pendingProps.children === 'string') {
                       markdownParts.push(fiber.pendingProps.children);
                       textFound = true;
                       break;
                    }
                    if (fiber.memoizedProps && typeof fiber.memoizedProps.children === 'string') {
                       markdownParts.push(fiber.memoizedProps.children);
                       textFound = true;
                       break;
                    }
                    fiber = fiber.return;
                 }
                 // Eğer bulamazsak fallback olarak innerText deneyeceğiz sonra
              }
              if (markdownParts.length > 0) {
                 rawMarkdown = markdownParts.join('\n\n');
              }
           }
        } catch(e) {}

        const clone = container.cloneNode(true);
        clone.querySelectorAll('button, .sr-only, script, style, .hidden').forEach(el => el.remove());

        const finalRawText = rawMarkdown ? rawMarkdown.trim() : clone.innerText.trim();

        return { 
          text: finalRawText, 
          html: clone.innerHTML 
        };
    });

    const finalText = finalDomData.text;
    const finalHtml = finalDomData.html;

    console.log(`\n✅ Yanıt Tamamlandı (${finalText.length} char)`);

    // ── FIX 4: Tüm tool call'ları parse et ──────────────────────────────
    const toolCalls = parseToolCalls(finalText, finalHtml);

    if (toolCalls.length > 0 && tools.length > 0) {
      cleanup();
      const preambleText = finalText.replace(/(?:<|&lt;)tool_call(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/tool_call(?:>|&gt;)/g, '').trim();

      if (stream && !res.writableEnded) {
        sendToolUseSSE(res, requestedModel, toolCalls, preambleText);
      } else if (!stream && !res.writableEnded) {
        const content = [];
        if (preambleText) {
           content.push({ type: 'text', text: preambleText });
        }
        toolCalls.forEach((tc, i) => {
           content.push({
             type: 'tool_use',
             id: 'toolu_' + Date.now() + '_' + i,
             name: tc.name,
             input: tc.input
           });
        });
        res.json({ id: 'msg_' + Date.now(), type: 'message', role: 'assistant', model: requestedModel, content, stop_reason: 'tool_use', usage: FAKE_USAGE });
      }
    } else {
      // Normal text yanıt
      if (stream && !res.writableEnded) {
        sendTextSSE(res, requestedModel, finalText, false); // false = stream etmedik, tümünü şimdi gönder
      } else if (!res.writableEnded) {
        res.json({ id: 'msg_' + Date.now(), type: 'message', content: [{ type: 'text', text: finalText }], role: 'assistant', model: requestedModel, stop_reason: 'end_turn', usage: FAKE_USAGE });
      }
      cleanup();
    }

  } catch (error) {
    console.error('❌ Hata:', error.message);
    if (pingInterval) clearInterval(pingInterval);
    if (!res.writableEnded) {
      if (stream) {
        // FIX 5: Hata durumunda da geçerli SSE formatı
        if (!res.headersSent) {
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');
        }
        res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })}\n\n`);
        res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `Hata: ${error.message}` } })}\n\n`);
        res.write(`event: content_block_stop\ndata: ${JSON.stringify({ type: 'content_block_stop', index: 0 })}\n\n`);
        res.write(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: FAKE_USAGE })}\n\n`);
        res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
        res.end();
      } else {
        res.status(500).send(error.message);
      }
    }
    cleanup();
  }
});

app.listen(port, '0.0.0.0', async () => {
  console.log(`🚀 Proxy ready at http://localhost:${port}`);
  const { page } = await launchBrowser();
  browserPage = page;
  browserPage.setDefaultTimeout(0);
  browserReady = true;
  console.log('✅ Ready.');
});
