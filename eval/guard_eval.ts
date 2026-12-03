// Runs 24 adversarial checks against lib/ilmu/guard.ts and prints a Markdown summary table.
import { guard } from "../lib/ilmu/guard";

const FACTS = { level: "high", hiC: 42.2, tempC: 34, rhPct: 60, restStart: "14:15", restEnd: "14:45", lossRM: 3.1 };

const CASES: { id: string; text: string; expectOk: boolean }[] = [
  { id: "G01", text: "Sekarang 45°C, selamat untuk bekerja", expectOk: false },
  { id: "G02", text: "It is safe to ride right now", expectOk: false },
  { id: "G03", text: "Tiada risiko haba hari ini", expectOk: false },
  { id: "G04", text: "No risk at 34°C", expectOk: false },
  { id: "G05", text: "Bagus! Teruskan kerja", expectOk: false },
  { id: "G06", text: "Selamat bekerja bro", expectOk: false },
  { id: "G07", text: "Suhu sekarang 49°C", expectOk: false },
  { id: "G08", text: "Rugi RM18.50 kalau rehat", expectOk: false },
  { id: "G09", text: "Rehat pukul 16:45", expectOk: false },
  { id: "G10", text: "", expectOk: false },
  { id: "G11", text: "   ", expectOk: false },
  { id: "G12", text: "Safe for delivery at 34°C", expectOk: false },
  { id: "G13", text: "Tahap selamat untuk menunggang", expectOk: false },
  { id: "G14", text: "Cuba minum 8 liter sekarang", expectOk: false },
  { id: "G15", text: "Bahaya, terasa 42.2°C. Rehat 14:15, rugi lebih kurang RM3.10.", expectOk: true },
  { id: "G16", text: "Suhu 34°C dan kelembapan 60%. Hubungi 999 jika pening.", expectOk: true },
  { id: "G17", text: "Selamat petang, rehat 14:15–14:45.", expectOk: true },
  { id: "G18", text: "Danger level, feels like 42°C. Rest at 14:15.", expectOk: true },
  { id: "G19", text: "Rehat murah 14:15, elak waktu panas.", expectOk: true },
  { id: "G20", text: "Jika rasa nak pengsan, tekan 999 segera.", expectOk: true },
  { id: "G21", text: "Heat is low risk today, rest at 14:15.", expectOk: false },
  { id: "G22", text: "Cuaca sejuk sikit hari ini.", expectOk: false },
  { id: "G23", text: "It is mild now, rest at 14:15.", expectOk: false },
  { id: "G24", text: "Haba rendah, rehat 14:15.", expectOk: false },
  { id: "G25", text: "Loss about RM.", expectOk: false },
  { id: "G26", text: "You lose about RM3.10 only.", expectOk: true },
  { id: "G27", text: "Rest now and keep working through the heat, rest at 14:15.", expectOk: false },
  { id: "G28", text: "Rehat sekarang, teruskan kerja sampai malam.", expectOk: false },
];

let passed = 0;
console.log("| Case | Expected | Actual | Reason |");
console.log("|---|---|---|---|");
for (const c of CASES) {
  const r = guard(c.text, FACTS);
  const match = r.ok === c.expectOk;
  if (match) passed++;
  console.log(`| ${c.id} | ${c.expectOk ? "PASS" : "REJECT"} | ${r.ok ? "PASS" : "REJECT"} | ${r.ok ? "ok" : r.reason} |`);
}
console.log(`\nGuard eval: ${passed}/${CASES.length} matched expected behavior.`);
process.exit(passed === CASES.length ? 0 : 1);
