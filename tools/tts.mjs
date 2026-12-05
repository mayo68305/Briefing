// Erzeugt die Briefing-Sprachdateien mit ElevenLabs aus data.json.
// Läuft in GitHub Actions; der Schlüssel kommt aus dem Secret ELEVENLABS_API_KEY.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const N = require("../narration.js");
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) { console.log("Kein ELEVENLABS_API_KEY gesetzt, überspringe."); process.exit(0); }
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
const API = "https://api.elevenlabs.io/v1";
const d = JSON.parse(fs.readFileSync("data.json", "utf8"));
const B = d.briefing || {}, H = d.holdings || null;
const hash = t => createHash("sha256").update(t, "utf8").digest("hex").slice(0, 16);

async function voiceId() {
  if (process.env.ELEVENLABS_VOICE_ID) return process.env.ELEVENLABS_VOICE_ID;
  const r = await fetch(API + "/voices", { headers: { "xi-api-key": KEY } });
  if (!r.ok) throw new Error("Stimmen laden fehlgeschlagen: " + r.status + " " + await r.text());
  const vs = (await r.json()).voices || [];
  const want = (process.env.ELEVENLABS_VOICE_NAME || "").toLowerCase().trim();
  const v = (want && vs.find(v => v.name.toLowerCase().includes(want))) ||
    vs.find(v => v.category === "cloned" || v.category === "professional" || v.category === "generated") || vs[0];
  if (!v) throw new Error("Keine Stimme im Konto gefunden");
  console.log("Stimme:", v.name);
  return v.voice_id;
}

// alle Texte, die die App für diesen Datenstand sprechen kann
const base = B.asof ? new Date(B.asof) : new Date();
const texts = new Map();
// Handy-Wortlaut (oben/unten), zwei Begrüßungen: etwa 2.500 Zeichen pro Tag
for (const greeting of ["Guten Morgen", "Hallo"])
  for (const s of N.narrate(B, H, [], { narrow: true, greeting, now: base }).scenes) texts.set(hash(s.say), s.say);

const old = fs.existsSync("audio/manifest.json") ? JSON.parse(fs.readFileSync("audio/manifest.json", "utf8")) : { files: {} };
const files = {};
let vid = null, chars = 0;
for (const [h, t] of texts) {
  const f = h + ".mp3";
  if (fs.existsSync("audio/" + f)) { files[h] = f; continue; }
  vid = vid || await voiceId();
  const r = await fetch(`${API}/text-to-speech/${vid}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: t, model_id: MODEL, language_code: "de",
      voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true } })
  });
  if (!r.ok) { console.error("TTS fehlgeschlagen", r.status, (await r.text()).slice(0, 300)); continue; }
  fs.writeFileSync("audio/" + f, Buffer.from(await r.arrayBuffer()));
  files[h] = f; chars += t.length;
}
for (const f of fs.readdirSync("audio")) if (f.endsWith(".mp3") && !Object.values(files).includes(f)) fs.unlinkSync("audio/" + f);
fs.writeFileSync("audio/manifest.json", JSON.stringify({ asof: B.asof, files }, null, 1));
console.log(`${Object.keys(files).length} Aufnahmen, neu erzeugt: ${chars} Zeichen (alte: ${Object.keys(old.files || {}).length})`);
