# TEDUH — Prototype Spec (pages, menus, components, flows)

Mobile-first PWA, designed at 390×844 (iPhone 14) and 360×800 (mid-range Android). Default language BM; EN, 中文 and தமிழ் switchable (zh/ta marked `needsNativeReview`). Tamil users get text input because ILMU ASR supports EN/BM/ZH only.

---

## 1. Site map

```
/mula                 Onboarding (4 steps, ≤60 s)          — shown once, no nav
/                     TAB 1  Hari Ini (Today)              — bottom nav
/pendapatan           TAB 2  Pendapatan (Earnings scan)    — bottom nav
/tunggu               TAB 3  Mod Tunggu (Voice waiting)    — bottom nav
(overlay)             Saya rasa tak sihat (999 first)      — red button on every tab
(sheet)               Tetapan (Settings)                   — gear icon, top right
/demo                 Hot-noon simulation for judges       — link in footer + README
/ai                   AI transparency + hallucination guard — README link only
/privasi              Privacy & limits (4 languages)        — link in Settings
```

**Bottom nav (3 tabs):** `🌡 Hari Ini` · `📸 Pendapatan` · `🎙 Tunggu`
**Header:** `TEDUH` logo · data-age chip ("3 min lalu") · `⚙` Settings
**Above the nav on every tab:** full-width red button **`🤒 Saya rasa tak sihat`**

---

## 2. Onboarding `/mula` (4 steps, every step skippable)

| Step | Screen | Stored |
|---|---|---|
| 1 Bahasa | 4 big buttons: Bahasa Melayu (default, highlighted) · English · 中文 · தமிழ் | `localStorage.lang` |
| 2 Lokasi | "Benarkan lokasi" (Geolocation, rounded to 0.01°) **or** "Pilih kawasan" list (PJ, Subang, Shah Alam, KL, Puchong, Cheras…). Denied GPS is a normal path. | `grid` |
| 3 Kerja | Experience: `< 2 minggu` / `2 minggu–6 bulan` / `> 6 bulan` · shift time slider (default 10:00–21:00) · rest length 15/20/30 min | `experience_band`, `shift`, `rest_min` |
| 4 Notifikasi | Why: "Supaya TEDUH boleh ingatkan masa rehat walaupun skrin mati". Button → `Notification.requestPermission()`. Battery guide by phone brand. "Tambah ke skrin utama" tip. | push subscription |

Finish → creates the anonymous device token → goes to Hari Ini. If no earnings yet, Hari Ini shows a card: "Imbas pendapatan untuk Rehat Murah yang tepat →".

---

## 3. TAB 1 — Hari Ini `/`

```
┌──────────────────────────────────┐
│ TEDUH        ⏱ 3 min lalu    ⚙  │
│ ┌──────────────────────────────┐ │
│ │ 🟠  BAHAYA                   │ │  RiskCard (full-card colour)
│ │ Terasa 41°C                  │ │  HI, big number
│ │ 33°C · 62% kelembapan        │ │  raw inputs
│ │ ⚡ Cahaya matahari kuat      │ │  escalation reason (if any)
│ │ "Rehat 14:15 di Petronas SS2,│ │  ILMU phrasing (fallback template)
│ │  rugi lebih kurang RM3 je."  │ │
│ │ [Kenapa?]                    │ │  bottom sheet, ILMU explain
│ └──────────────────────────────┘ │
│ REHAT MURAH HARI INI              │
│ 10 11 12 13 14 15 16 17 18 19 20  │  TimelineStrip: colour per hour (heat)
│ ▂▅▆▆▃▁▂▂▅▆▄  RM/jam               │  bars = expected RM/h (posterior)
│        [■■ 14:15–14:45 ■■]        │  green block = Rehat Murah
│ Rugi dijangka RM3 · elak 30 min   │
│ Bahaya                            │
│ 🔋 Bateri Bahang 64% (anggaran)   │  ExposureBattery
│ 📍 Petronas SS2 · 280 m  [Waze]   │  NearestSpot (verified first)
│ [▶ Mula Syif] / [⏹ Tamat Syif]   │  shift toggle
│ [☀ Simulasi Tengahari] (toggle)   │  shows 42°C scenario on Home
│ ⚠ MetMalaysia: … (if any)         │  separate banner, never changes level
├──────────────────────────────────┤
│ 🤒 Saya rasa tak sihat            │
│ 🌡 Hari Ini | 📸 Pendapatan | 🎙 Tunggu │
└──────────────────────────────────┘
```

**States:** loading (skeleton, no spinner over 1 s) · stale > 30 min (amber chip) · > 60 min ("Tidak dapat sahkan risiko semasa") · offline (last values plus their age) · no earnings (plan uses the prior; card "Imbas pendapatan") · location denied (area picker).

**Data:** `GET /api/today?grid=…` → `{risk, forecast[], plan, exposure, spot, location, dataAge}`. (Met-department warnings: not integrated — removed from the contract rather than returned as a null that could be misread as “no warning”.) Refresh every 15 min while visible, and on focus if older than 5 min.

**Kenapa? sheet:** ILMU (`ilmu-mini-v3.3`) explains using only `{tempC, rhPct, hiC, level, reason}`. Validated. Template fallback.

---

## 4. TAB 2 — Pendapatan `/pendapatan`

```
┌──────────────────────────────────┐
│ Pendapatan anda                   │
│ [📸 Ambil gambar]  [🖼 Muat naik]  │
│ Tip: potong nama/ID sebelum muat  │
│ naik. Gambar tidak disimpan.       │
│ ── Hasil imbasan (ILMU Vision) ── │
│ Platform: Foodpanda · 2 Dis       │
│ ┌──────┬────────┬──────┐          │
│ │ Masa │ RM     │  ✎   │          │  editable table
│ │12:05 │ 6.20   │      │          │
│ │12:31 │ 5.40   │      │          │
│ │ …    │        │      │          │
│ └──────┴────────┴──────┘          │
│ Jumlah dibaca RM 84.60 ✓ sama     │  sum check vs total on screen
│ dengan jumlah di skrin            │
│ [Simpan]   [+ Tambah manual]      │
│ ── Lengkung RM/jam anda ──        │
│ 10 ▂ 11 ▅ 12 ▇ 13 ▆ 14 ▂ …        │  posterior mean ± band
│ Berdasarkan 3 hari · makin tepat  │
│ setiap hari                       │
└──────────────────────────────────┘
```

**Flow:** pick image → client compresses to ≤ 1600 px JPEG → `POST /api/earnings/scan` (multipart) → server calls `ilmu-vision-v1.3` with the JSON schema → validator (times inside one day, amounts 1–100, sum check) → returns rows plus `sumMatches` → rider corrects or confirms → `POST /api/earnings/save` aggregates to `earnings_hourly(date, hour, orders, rm)` → posterior recomputed. **The image is never written to disk or DB.**

**States:** parsing (progress 1–3 s) · low confidence (rows highlighted yellow) · sum mismatch ("Semak baris bertanda") · failed ("Tak dapat baca. Isi manual?") · no API key (manual table only).

---

## 5. TAB 3 — Mod Tunggu `/tunggu`

```
┌──────────────────────────────────┐
│ 🟠 BAHAYA · 41°C   Rehat 14:15    │  3-item high-contrast HUD
│ 📍 Petronas SS2 280 m             │
│                                   │
│        ┌──────────────┐           │
│        │   🎙 TAHAN    │           │  hold-to-talk, bottom half = button
│        │  UNTUK CAKAP │           │
│        └──────────────┘           │
│ Anda: "bro panas gila, bila boleh │  transcript (ASR)
│ rehat?"                           │
│ TEDUH 🔊: "Sekarang Bahaya, 41°C. │  answer (spoken by TTS)
│ Rehat murah 14:15, 25 minit lagi, │
│ rugi lebih kurang RM3."           │
│ [🔇 Senyap]  [💧 Dah minum] [🛌 Dah rehat] │
│ Tamil: "Input suara tidak tersedia│
│ untuk Bahasa Tamil. Sila taip."   │
└──────────────────────────────────┘
```

**Flow:** MediaRecorder (webm/opus, ≤ 15 s) → `POST /api/voice/ask` → server: `ilmu-asr-v4.2` (language hint from settings, `prompt` with rider words like "rehat, Petronas, order") → agent `ilmu-v3.1` with tools (`get_risk`, `get_rehat_plan`, `find_spot`, `log_event`, `open_unwell`) → validator → `ilmu-tts-v2.1` (voice_1, mp3, speed 1.0) → returns `{transcript, replyText, audioBase64, toolTrace}`.
**Proactive alert:** when the level rises to high/very_high, or 5 min before the Rehat Murah slot, the page speaks a template line (no API needed) and shows a toast. Mute persists.
**Hard rules:** symptom words ("pening", "nak pitam", "muntah", 头晕) → the agent must call `open_unwell` → the overlay opens; the AI does not answer medically. "Selamat ke?" → current level plus one action, never yes/no.

---

## 6. Overlay — Saya rasa tak sihat

Order is fixed and never AI-generated:
1. **`📞 HUBUNGI 999`** (`tel:999`): the first element on first paint, works offline.
2. Checklist (MOH-based, 7 items): confused · stopped sweating while very hot · hot red skin · feel like fainting · vomiting · severe headache · racing heartbeat.
3. **Any tick** → red card "DAPATKAN BANTUAN SEGERA" · 999 · "Pindah ke teduh, longgarkan pakaian, sejukkan badan dengan air." · `navigator.share` with the rounded area name.
4. **No tick** → neutral copy (never "Bagus"): "Tiada tanda bahaya dipilih. Ini bukan diagnosis. Rehat di teduh dan minum air. Jika makin teruk, hubungi 999." Re-check prompt after 15 min.
5. Nothing from this overlay is stored except an event `unwell_opened` (no answers).

---

## 7. Settings sheet
Language · area · experience · shift hours · rest length · voice (voice_1 female / voice_2 male) and speed · notifications on/off · `Padam data saya` (confirm → DELETE `/api/user`, clears localStorage, new token) · links to `/privasi` and `/ai`.

---

## 8. `/demo` (judges)
Banner "⚠ SIMULASI — BUKAN DATA SEBENAR". Fixed inputs: 34°C, 60% RH, solar 750 W/m² → HI ≈ 42.2°C → `high`, plus a synthetic earnings curve and a fake push notification. Buttons: "Main suara contoh" (pre-recorded noisy clip runs through real ASR when a key is set), "Imbas contoh screenshot" (synthetic screenshot through real Vision). Demo data is never written to real tables.

## 9. `/ai` (judges, no nav link)
- Table: feature → ILMU model → what ILMU does → what code does.
- Live 24 h stats from `ilmu_logs`: calls, p50/p95 latency, fallback rate, cache hits, languages.
- Last voice turn: transcript → tool calls (trace) → reply (anonymised).
- **Hallucination Guard tester:** text box; paste "Sekarang 45°C, selamat untuk bekerja" → shows `rejected: invented number 45; banned phrase` → shows the template used instead.
- OCR and ASR eval results (accuracy tables), and links to `/prompts/*.md` on GitHub.

---

## 10. Design system
- **Level colours (always with icon + word):** Rendah `#16A34A` 🟢 · Berhati-hati `#EAB308` 🟡 · Bahaya `#EA580C` 🟠 · Bahaya Ekstrem `#DC2626` 🔴 (pulse animation, reduced-motion respected).
- **Rehat Murah green:** `#059669`. **Background:** `#0B1220` (dark, sunlight contrast) with a light mode toggle.
- **Type:** Inter / system; HI number 56 px; body ≥ 16 px; tap targets ≥ 48 px.
- **Layout rules:** no lone cards on a row, no inner scroll areas, generous padding, WCAG AA contrast.
- **Copy rules:** no "selamat"/"safe" for a level; never "Bagus" after the checklist; RM figures always labelled "lebih kurang" (approximately).

## 11. Acceptance criteria (prototype is "done" when)
- [ ] Every page renders at 360 px and 390 px with no horizontal scroll.
- [ ] 999 is the first painted element in the overlay (Playwright check).
- [ ] With `ILMU_API_KEY=""`: Hari Ini shows the level and plan; Pendapatan offers manual entry; Tunggu shows text input and templates.
- [ ] One real screenshot → table → save → timeline updates the Rehat Murah block.
- [ ] One real voice question in noise → spoken answer in under 5 s p95.
- [ ] `/ai` guard rejects an invented number and a banned phrase.
- [ ] Lighthouse mobile ≥ 85; Home under 2 s on 4G.
