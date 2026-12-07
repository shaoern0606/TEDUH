"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { PrefLang } from "@/lib/prefs";
import { usePrefs } from "@/lib/usePrefs";

const COPY: Record<PrefLang, { title: string; points: string[]; back: string }> = {
  ms: {
    title: "Privasi & Had TEDUH",
    points: [
      "Tiada nama, nombor telefon, nombor IC atau akaun bank diminta.",
      "Tangkapan skrin pendapatan dihantar ke perkhidmatan ILMU Vision untuk membaca masa dan jumlah order. TEDUH sendiri tidak menyimpan gambar itu, tetapi dasar simpan penyedia belum disahkan secara bertulis - anggap gambar sebagai data yang keluar dari telefon anda.",
      "Jumlah pendapatan disimpan secara tanpa nama mengikut pelayar/peranti (tiada log masuk). Peranti baharu atau data laman dikosongkan tidak boleh memulihkannya.",
      "Jawapan senarai semak kesihatan tidak disimpan di mana-mana pelayan.",
      "Kawasan yang disimpan dibundarkan kepada ~1 km (0.01 darjah). Untuk cuaca semasa dan tempat teduh terdekat, setiap permintaan guna kedudukan anda (~100 m); ia tidak disimpan.",
      "Jika pelayan tiada salinan pendapatan anda, jumlah yang disimpan dalam telefon ini dihantar bersama setiap permintaan pelan haba supaya kos rehat tetap milik anda. Ia digunakan untuk jawapan itu sahaja dan tidak disimpan oleh TEDUH.",
      "\"Hantar lokasi tepat kepada kawan\" (skrin tak sihat) membuka aplikasi kongsi atau SMS telefon anda. Lokasi hanya pergi kepada orang yang anda pilih; TEDUH tidak menerimanya.",
      "Rekod peristiwa dipadam automatik selepas 30 hari, atau bila-bila masa melalui Tetapan → Padam data saya.",
      "TEDUH bukan peranti perubatan. Jika rasa tidak sihat, hubungi 999 segera.",
    ],
    back: "Kembali ke Hari Ini",
  },
  en: {
    title: "Privacy & Limits",
    points: [
      "No name, phone number, IC or bank account is collected.",
      "Earnings screenshots are sent to the ILMU Vision service to read order times and amounts. TEDUH itself never stores the image, but we have not yet received written confirmation of the provider's retention policy, so treat the screenshot as data leaving your phone.",
      "Earnings totals are stored anonymously per browser/device (no login). A new device or cleared site data cannot recover them.",
      "Unwell checklist answers stay in memory only and are never saved.",
      "Your saved area is rounded to ~1 km (0.01 deg). For live weather and the nearest shade, each request uses your position (~100 m); it is not stored.",
      "If the server has no copy of your earnings, the totals saved on this phone are sent with each heat-plan request so the rest cost is still yours. They are used for that answer only and not stored by TEDUH.",
      "\"Send my exact location to a friend\" (unwell screen) opens your phone's share or SMS app. The location goes only to the person you pick; TEDUH never receives it.",
      "Event logs expire after 30 days, or immediately via Settings → Delete my data.",
      "TEDUH is not a medical device. If you feel unwell, call 999 immediately.",
    ],
    back: "Back to Today",
  },
  zh: {
    title: "隐私与使用限制",
    points: [
      "不收集姓名、电话号码、身份证号码或银行账户资料。",
      "收入截图会发送至 ILMU Vision 识别服务读取订单时间和金额。TEDUH 本身不保存该图片，但服务商保留政策尚未获书面确认 - 请将截图视为离开您手机的数据。",
      "收入总额按浏览器/设备匿名保存（无需登录）。换设备或清除网站数据后无法恢复。",
      "健康检查清单作答仅留在本机内存中，从不上传或存储。",
      "保存的区域取整到约 1 公里（0.01 度）。实时天气与最近遮荫点查询使用约 100 米精度的位置，且不会保存。",
      "活动记录会在 30 天后自动清除，您也可随时在设置中点击「删除我的数据」立即清除。",
      "TEDUH 不是医疗设备。如感不适请立即拨打 999。",
    ],
    back: "返回今日",
  },
  ta: {
    title: "தனியுரிமை & வரம்புகள்",
    points: [
      "பெயர், தொலைபேசி எண், அடையாள அட்டை அல்லது வங்கி கணக்கு விவரம் சேகரிக்கப்படாது.",
      "வருமானப் படங்கள் ஆர்டர் நேரம்/தொகையை படிக்க ILMU Vision சேவைக்கு அனுப்படும். TEDUH அந்தப் படத்தை சேமிக்காது; வழங்குநர் சேமிப்பு கொள்கை இன்னும் எழுத்துறுதியில்லை. படம் போனை விட்டு வெளியேறும் தரவாக கருத்துங்கள்.",
      "வருமான தொகைகள் உலாவி/சாதனம் பேரில்லாமே சேமிக்கப்படும் (உள்நுழைவு இல்லை). புதிய சாதனம் அல்லது அழிக்கப்பட்ட தரவை மீட்ட முடியாது.",
      "உடல்நலக் கேள்வி பதில்கள் நினைவகத்தில் மட்டுமே இருக்கும்; சேமிக்கப்படாது.",
      "வானிலை மற்றும் நிழல் இடங்களை அறிய இடம் ~1 கிமீ அளவிற்கு மட்டும் எடுக்கப்படும்.",
      "பதிவுகள் 30 நாட்களில் தானாக அழியும், அல்லது அமைப்புகள் → என் தரவை அழி மூலம் உடனே நீக்கலாம்.",
      "TEDUH மருத்துவக் கருவி அல்ல. உடல்நிலை சரியில்லையெனில் உடனே 999 அழைக்கவும்.",
    ],
    back: "இன்று பக்கத்திற்குத் திரும்பு",
  },
};

export default function PrivasiPage() {
  const { prefs } = usePrefs();
  const [lang, setLang] = useState<PrefLang>("ms");
  useEffect(() => {
    setLang(prefs.lang);
  }, [prefs.lang]);
  const c = COPY[lang];
  return (
    <main className="mx-auto min-h-dvh w-full max-w-[480px] px-4 py-6">
      <div className="flex gap-1.5">
        {(["en", "ms"] as const).map((l) => (
          <button key={l} type="button" onClick={() => setLang(l)} className={`min-h-12 flex-1 rounded-[12px] border text-[13px] font-bold ${lang === l ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-surface"}`}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-[22px] bg-surface p-5">
        <h1 className="font-[family-name:var(--font-display)] text-[24px]">{c.title}</h1>
        <ul className="mt-4 list-disc space-y-2.5 pl-5 text-[15px] leading-snug text-ink">
          {c.points.map((p) => <li key={p}>{p}</li>)}
        </ul>
      </div>
      <Link href="/" className="mt-4 flex min-h-12 items-center justify-center rounded-[14px] bg-teduh font-bold text-white">{c.back}</Link>
    </main>
  );
}
