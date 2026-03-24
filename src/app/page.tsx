import Link from "next/link";

import { getExams } from "@/lib/exams";

export default function Home() {
  const exam = getExams()[0];
  const subjectCount = exam.subjects.length;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-10 px-5 py-6 sm:px-8 lg:px-10">
      <section className="overflow-hidden rounded-[2.5rem] border border-white/70 bg-white/92 shadow-[0_36px_120px_rgba(15,23,42,0.1)]">
        <div className="grid gap-10 px-6 py-8 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:px-10 lg:py-12">
          <div className="space-y-7">
            <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
              DUSNote Growth Layer
            </span>
            <div className="space-y-4">
              <h1 className="max-w-4xl font-display text-5xl leading-[0.96] text-[var(--ink)] sm:text-6xl lg:text-7xl">
                PDF ile hazırladığınız denemeyi canlı web sınavına dönüştürün.
              </h1>
              <p className="max-w-2xl text-base leading-8 text-[var(--muted)] sm:text-lg">
                Ana uygulamadan bağımsız bir microsite kurup öğrenciyi tek link ile
                sınava alırsınız. Sınav bitince sonuç, branş kırılımı ve uygulamaya
                yönlendiren CTA aynı akışta çalışır.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href={`/sinav/${exam.slug}`}
                className="inline-flex items-center justify-center rounded-full bg-[var(--ink)] px-6 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-[0_24px_50px_rgba(15,23,42,0.16)]"
              >
                Sınav prototipini aç
              </Link>
              <a
                href="#mimari"
                className="inline-flex items-center justify-center rounded-full border border-[var(--line)] px-6 py-3 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--paper)]"
              >
                Mimarinin özeti
              </a>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[1.8rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Veri seti
              </p>
              <p className="mt-3 text-4xl font-semibold text-[var(--ink)]">
                {exam.questionCount}
              </p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                PDF içinden ayrıştırılmış soru, şık, cevap ve açıklama.
              </p>
            </div>
            <div className="rounded-[1.8rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Branş
              </p>
              <p className="mt-3 text-4xl font-semibold text-[var(--ink)]">
                {subjectCount}
              </p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                Temel ve klinik bilimler için tam dağılım.
              </p>
            </div>
            <div className="rounded-[1.8rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Yayın modeli
              </p>
              <p className="mt-3 text-4xl font-semibold text-[var(--ink)]">Vercel</p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                Ayrı root directory ile ana iOS projeden bağımsız deploy.
              </p>
            </div>
            <div className="rounded-[1.8rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                Canlı katman
              </p>
              <p className="mt-3 text-4xl font-semibold text-[var(--ink)]">Realtime</p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                Oturum, sayaç, cevap kaydı ve final sıralaması.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
            Neden Ayrı Site
          </span>
          <h2 className="mt-4 font-display text-4xl text-[var(--ink)]">
            Uygulamaya trafik taşıyan giriş tüneli.
          </h2>
          <p className="mt-4 text-base leading-7 text-[var(--muted)]">
            Link paylaşılır, öğrenci sınava girer, sonuç ekranında uygulamanın analiz,
            soru bankası ve tekrar sistemi için yönlendirilir. Böylece sınav hem içerik
            ürünü hem acquisition kanalı olur.
          </p>
          <div className="mt-6 space-y-3">
            {[
              "SEO ve sosyal medya paylaşımı için bağımsız landing page",
              "Uygulamayı indirmeden deneme çözme eşiği çok düşer",
              "Sınav bitiminde DUSNote'a geçiş CTA'sı daha net çalışır",
            ].map((item) => (
              <div
                key={item}
                className="rounded-[1.25rem] border border-[var(--line)] bg-[var(--paper)] px-4 py-3 text-sm text-[var(--ink)]"
              >
                {item}
              </div>
            ))}
          </div>
        </div>

        <div id="mimari" className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
            Mimari
          </span>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <article className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                1. Sunum
              </p>
              <h3 className="mt-3 text-2xl font-semibold text-[var(--ink)]">Next.js</h3>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Landing page, sınav ekranı, sonuç sayfası ve dönüşüm CTA&apos;ları.
              </p>
            </article>
            <article className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                2. Veri
              </p>
              <h3 className="mt-3 text-2xl font-semibold text-[var(--ink)]">Supabase</h3>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Oturum, katılımcı, cevap ve liderlik tablosu için tek backend.
              </p>
            </article>
            <article className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                3. İçerik
              </p>
              <h3 className="mt-3 text-2xl font-semibold text-[var(--ink)]">PDF → JSON</h3>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Hazırladığınız PDF, script ile sınav datasetine çevrilir.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-white/70 bg-white/92 p-6 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
        <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--paper-2)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--muted)]">
          Ürün Akışı
        </span>
        <div className="mt-6 grid gap-4 lg:grid-cols-4">
          {[
            {
              title: "Kayıt",
              text: "Ad soyad ve e-posta ile tek seferde giriş. İsterseniz sınav kodu da eklenir.",
            },
            {
              title: "Canlı Başlangıç",
              text: "Sayaç sunucu zamanına göre başlar. Geç kalan öğrenci kalan süre ile oturuma girer.",
            },
            {
              title: "Sınav Deneyimi",
              text: "Optik form, işaretleme, otomatik kaydetme ve süre bitince otomatik teslim.",
            },
            {
              title: "Dönüşüm",
              text: "Sonuç ekranında analiz, soru bankası ve DUSNote uygulama yönlendirmesi.",
            },
          ].map((step) => (
            <article
              key={step.title}
              className="rounded-[1.5rem] border border-[var(--line)] bg-[var(--paper)] p-5"
            >
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--muted)]">
                {step.title}
              </p>
              <p className="mt-3 text-sm leading-6 text-[var(--ink)]">{step.text}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
