# DUS Deneme Microsite

Bu klasör, DUSNote ana iOS uygulamasından bağımsız çalışan canlı deneme sınavı sitesi için hazırlandı.

## Ne Hazır

- Landing page ve public exam sayfası
- Öğrenci kayıt akışı
- Server-synced sınav sayacı
- Cevap autosave API'leri
- Süre bitince otomatik teslim
- Sonuç, branş kırılımı ve leaderboard ekranı
- PDF -> JSON veri pipeline'ı
- JSON -> Supabase publish scripti
- Yeni canlı oturum açma scripti

## Mimari

- Frontend: Next.js
- Hosting: Vercel
- Database/API: Supabase REST + Postgres
- İçerik: PDF -> JSON -> `exam_templates` / `exam_questions`

## Environment

`.env.local` oluşturup şu değişkenleri girin:

```bash
cp .env.example .env.local
```

Gerekli değişkenler:

```env
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_CTA_URL=
```

## Supabase Kurulumu

1. Supabase projesi açın.
2. SQL Editor içinde [supabase/schema.sql](/Users/goktugyersel/Desktop/xcode/DusApp/dus-deneme-web/supabase/schema.sql) çalıştırın.
3. `.env.local` içine proje URL ve service role key ekleyin.

## PDF'den JSON Üretme

```bash
python3 scripts/extract_dus_pdf.py \
  --input /Users/goktugyersel/Downloads/DUS_Deneme_Sinavi.pdf \
  --output src/data/exams/dus-deneme-mart-2026.json \
  --slug dus-deneme-mart-2026 \
  --duration-minutes 150
```

## JSON'ı Supabase'e Yayınlama

```bash
npm run seed:exam -- --input src/data/exams/dus-deneme-mart-2026.json
```

Bu komut:
- exam template oluşturur veya günceller
- o template'e bağlı tüm soruları yeniden basar

## Canlı Oturum Açma

Örnek:

```bash
npm run create:session -- \
  --slug dus-deneme-mart-2026 \
  --title "Mart 2026 Canlı DUS Denemesi" \
  --starts-at "2026-03-30T20:00:00+03:00" \
  --duration-minutes 150 \
  --status registration \
  --wrong-deduction-ratio 0.25 \
  --cta-url "https://your-dusnote-link.com"
```

## Çalıştırma

```bash
npm install
npm run dev
```

## Vercel Deploy

Vercel proje ayarları:

- Root Directory: `dus-deneme-web`
- Framework Preset: `Next.js`
- Build Command: `npm run build`
- Install Command: `npm install`

Vercel environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_CTA_URL`

## Route'lar

- `/`: landing page
- `/sinav/[slug]`: public exam entry page
- `/api/exams/[slug]`: public exam/session payload
- `/api/exams/[slug]/join`: öğrenci kaydı
- `/api/attempts/[token]`: attempt state restore
- `/api/attempts/[token]/start`: sınavı başlat
- `/api/attempts/[token]/answers`: cevap kaydet
- `/api/attempts/[token]/submit`: sınavı teslim et

## Notlar

- Bu yapı service role key'i sadece server tarafında kullanır.
- Browser doğrudan Supabase tablolarına yazmaz.
- Öğrenci sayfayı yenilerse attempt token localStorage üzerinden geri yüklenir.
- Sonuç sıralaması `refresh_exam_rankings` SQL fonksiyonu ile güncellenir.
