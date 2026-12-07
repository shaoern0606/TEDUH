# Real User Validation Kit — consent form & observation checklist

For Phase E of the review plan. Print the consent form, have the rider sign before the session,
and fill one checklist copy per session. Do not record without signed consent (Terms §16.1).

---

## Consent form (bilingual BM/EN)

**BORANG PERSETUJUAN / CONSENT FORM — TEDUH App Testing**

Saya, ______________________ (nama penuh), rider platform ________________,
bermula di kawasan ________________, memahami dan bersetuju bahawa:

1. Saya menyertai ujian aplikasi TEDUH secara sukarela dan boleh berhenti pada bila-bila masa
   tanpa sebarang akibat.
2. Aplikasi ini BUKAN alat perubatan. Sekiranya saya rasa tidak sihat semasa ujian, saya akan
   berhenti ujian dan menghubungi 999 jika perlu.
3. Semasa ujian, TEDUH akan menyimpan secara tanpa nama: masa syif dan rehat,
   tahap haba yang ditunjukkan, amaran yang dihantar, dan (jika saya pilih untuk
   memasukkan) jumlah pendapatan sejam — selepas nama dan ID saya dibuang.
   Tangkapan skrin sendiri tidak disimpan. Log dipadam selepas 30 hari.
4. Saya bersetuju untuk dirakam (suara/skrin) semasa sesi untuk tujuan dokumentasi demo.
   Rakaman tidak akan menunjukkan pendapatan atau lokasi rumah saya.
5. Data tanpa nama ini boleh digunakan dalam hantaran hackathon ILMUcode: Jom Bina.

Tarikh: ____________  Tandatangan: ________________

I, ______________________ (full name), a rider on platform ________________, operating around
_______________, understand and agree that:

1. I am volunteering to test the TEDUH app and may stop at any time without consequence.
2. This app is NOT a medical device. If I feel unwell during testing, I will stop and call 999
   if needed.
3. During testing, TEDUH will store anonymously: shift and rest times, the heat
   levels shown, the alerts sent, and (only if I choose to enter them) hourly earnings
   totals — after my name and ID are cropped out. The screenshots themselves are
   never stored. Logs are deleted after 30 days.
4. I agree to be recorded (voice/screen) during the session for demo documentation. Recordings
   will not show my earnings or my home location.
5. This anonymised data may be used in the ILMUcode: Jom Bina hackathon submission.

Date: ____________  Signature: ________________

---

## Observation checklist (one per session, one per rider)

Fill in during the session. Mark PASS only if you actually observed it. Honesty over polish —
a FAIL here is a finding, not a problem to hide.

### Task 1 — First open (10-second comprehension)
- [ ] Rider opened the app on their own phone
- [ ] Within 10 seconds, rider could say in their own words what to do now
- [ ] Rider knew where to tap next WITHOUT being told
- Notes (exact words the rider used): ______________________________

### Task 2 — Shift & rest plan
- [ ] Rider started shift (Mula Syif) without help
- [ ] Rider read the rest suggestion and restated it correctly
- [ ] Rider either followed the rest or explained why not
- [ ] "Why?" explanation made sense to the rider (ask: "Do you believe this? Why?")
- Notes: ______________________________

### Task 3 — Earnings upload (OPTIONAL — skip if rider declines)
- [ ] Rider shown the crop-your-name tip
- [ ] Rider completed upload + correction flow, or stated why they stopped
- Notes: ______________________________

### Task 4 — Unwell flow
- [ ] Rider found "I feel unwell" without help
- [ ] 999 button was the first thing they saw
- [ ] Rider said they would use it in a real emergency (ask directly)
- Notes: ______________________________

### Post-session questions (record verbatim answers)
1. "What did the app tell you to do today?" ______________________________
2. "Did you trust the advice? Why / why not?" ______________________________
3. "What was confusing?" ______________________________
4. "Would you use this on a hot day next week?" ______________________________

### Success criteria (from the review plan)
- Task 1: rider answers unprompted (no leading) — target ≥ 1 of 2 riders
- Task 2: at least one real rest logged in the app
- Exit condition: rider cannot explain why a rest time was chosen → return findings to Phase B/C

### What to collect after consent
- Signed consent form (scan, keep offline)
- 3+ screenshots of the rider's real earnings pages (name/ID cropped) → `eval/fixtures/ocr/`
- 3+ short voice clips at a pickup spot → `eval/fixtures/asr/`
- The anonymised event logs are collected automatically by the app (shift/rest events)
