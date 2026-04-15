# Claude Web Proxy

Bu proje, **Claude.ai** web arayüzünü bir API gibi kullanmanıza olanak sağlayan bir ara katman (proxy) sunucusudur. Özellikle **Claude Code** gibi CLI araçlarını, ücretli API anahtarı olmadan Claude'un ücretsiz web arayüzü üzerinden çalıştırmak için tasarlanmıştır.

## Özellikler

- **Anthropic API Uyumluluğu:** `/v1/messages` ve `/v1/models` uç noktalarını taklit ederek mevcut araçlarla sorunsuz çalışır.
- **Otomatik Browser Yönetimi:** Playwright kullanarak tarayıcıyı (Chromium) otomatik olarak yönetir ve `claude.ai` üzerinden işlemleri gerçekleştirir.
- **Araç Çağırma (Tool Use) Desteği:** Claude'un ürettiği terminal komutlarını ve dosya işlemlerini (`Bash`, `Read`, `Write`, `Edit`, `Glob`, `Grep`) otomatik olarak yakalar ve istemciye iletir.
- **Hafıza Yönetimi:** Oturum sınırına gelindiğinde mevcut konuşma geçmişini `CLAUDE.md` dosyasına yedekler, böylece yeni bir oturumda bağlam kaybolmaz.
- **Gelişmiş Limit Tespiti:** Claude'un ücretsiz kullanım limitlerini (modal, bildirim, toast) hem İngilizce hem de Türkçe dillerinde anında tespit eder ve süreci otomatik olarak sonlandırarak hafızayı yedekler.
- **Dosya/Resim Desteği:** Base64 formatındaki dosyaları ve resimleri otomatik olarak ayıklar ve Claude'a yükler.
- **Profil Desteği:** Birden fazla kullanıcı profili (`start-web-proxy1.sh`, `start-web-proxy2.sh` vb.) ile farklı hesaplar arasında geçiş yapmayı kolaylaştırır.
- **Streaming (SSE) Desteği:** Yanıtları gerçek zamanlı olarak akış şeklinde iletir.

## Gereksinimler

- Node.js (v18+)
- Playwright ve bağımlılıkları

## Kurulum

1. Depoyu klonlayın.
2. Bağımlılıkları yükleyin:
   ```bash
   npm install
   ```
3. Playwright tarayıcılarını yükleyin:
   ```bash
   npx playwright install chromium
   ```

## Kullanım

### 1. Proxy Sunucusunu Başlatma

Aşağıdaki komutlardan birini kullanarak proxy'yi başlatın (her script farklı bir kullanıcı verisi dizini kullanır):

```bash
./start-web-proxy.sh
```

Sunucu başladığında bir tarayıcı penceresi açılacaktır. **İlk seferde manuel olarak Claude.ai'ye giriş yapmanız gerekmektedir.** Giriş yaptıktan sonra tarayıcı oturumu kaydedilecek ve sonraki seferlerde otomatik olarak kullanılacaktır.

### 2. Claude Code veya Diğer Araçlarla Bağlanma

Claude Code CLI'yı bu proxy üzerinden çalıştırmak için `ANTHROPIC_BASE_URL` değişkenini ayarlamanız yeterlidir:

```bash
export ANTHROPIC_BASE_URL=http://localhost:4000/v1
export ANTHROPIC_API_KEY=sk-any-key # Herhangi bir değer yazılabilir
claude
```

## Proje Yapısı

- `server.js`: Express sunucusu, API uç noktaları ve ana proxy mantığı.
- `scraper.js`: Playwright tarayıcı yönetimi.
- `CLAUDE.md`: Proje kuralları ve otomatik hafıza yedekleme dosyası.
- `.claude_scratch/`: Dosya yüklemeleri için geçici dizin.
- `claude_user_data/`: Tarayıcı oturum verileri.

## Notlar

- Bu araç, Claude.ai'nin ücretsiz kullanım limitlerine tabidir. Limit dolduğunda hafıza otomatik olarak `CLAUDE.md` dosyasına kaydedilir.
- Proje eğitim ve kişisel kullanım amaçlıdır.

## Lisans

ISC
