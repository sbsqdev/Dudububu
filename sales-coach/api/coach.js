// BoxStar AI Sales Coach — Vercel serverless function.
// Calls Claude through Vercel AI Gateway. On Vercel it authenticates with the
// project's OIDC token automatically; elsewhere set AI_GATEWAY_API_KEY.
// Optional: set COACH_ACCESS_CODE to require a code from the browser (stops strangers spending credits).

const GATEWAY = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const MODELS = {
  live: 'anthropic/claude-haiku-5.5',      // fast + cheap for real-time cues
  roleplay: 'anthropic/claude-haiku-5.5',
  analyze: 'anthropic/claude-sonnet-5.5',  // deeper post-call analysis
};

const KNOWLEDGE = `
COMPANY: BoxStar Moving (local + long-distance movers, plus a new move-out cleaning service "Broomstar").
SELLING POINTS: same-day booking discount; fully refundable deposit ($100); all wrapping & packing materials free except boxes;
packing service (day-before pack; kitchen-only pack; partial pack ≈ 75% of move time; non-binding: +1h small kitchen, +2h big kitchen);
move-out deep clean (everything except carpet shampoo; 30% off if booked today, scheduled day after move).

WEEK-AHEAD CONFIRMATION SCRIPT (7 steps): 1 Open & confirm date/time/addresses/access/new items → 2 Check packing progress
→ 3A mostly done: offer kitchen pack / 3B behind: offer day-before pack, fallback kitchen+fragiles (door-in-the-face)
→ 4 Lock in packing & state new total hours → 5 Offer move-out clean (rental? deposit riding on it? "the reason I ask is because…"; 30% off today)
→ 6 Objections (too expensive → materials free, start with kitchen; DIY → "tell me the day before"; think about it → "price or timing?")
→ 7 Recap & close (date, time, add-ons, email estimate, day-before call).

TEAM CONTEXT (week Nov 22–29, 2026): 36 jobs vs 42/wk 12-week average on ~flat leads (105 net vs 106 avg) → the gap is conversion + activity.
Close rate on net leads: Diana 46%, Anna 36%, Al 36%, David 32%, Rose 30%, Zee 19%. Connect rate: Al 37%, Anna 24%, Diana 21%, Zee 13%, David 10%, Rose 2%.
Daily log patterns (Nov 29): 5 of 9 calls ended "follow-up/will call back" but only 1 had a fixed callback time; 2 calls had no outcome logged;
one call skipped the customer's name and the urgency discount; a 5% discount was given with no commitment in return.

COACHING FRAMEWORKS (use and name them):
- Harvard Negotiation Project / Getting to Yes (Fisher & Ury): separate people from problem; focus on INTERESTS not positions (price is a position; the interest is "no surprise bill", "dad is paying", "done in 3 hours"); invent options (kitchen-only pack, 2 movers vs 3, weekday rate); use objective criteria (hourly rate × crew, free materials); know BATNA — what happens if they pick a cheaper unknown company. Never concede (discount) without trading for a commitment ("If I can hold that today, are you ready to lock the date?").
- Harvard PON: anchoring — state the full value before any discount; first number anchors.
- HBR "The Short Life of Online Sales Leads" (Oldroyd et al., 2011): contacting a lead within an hour makes qualification ~7x more likely than waiting longer → speed-to-lead.
- Ellen Langer (Harvard) "because" study: giving a reason raises compliance → "The reason I ask is because…".
- Cuddy/Fiske/Glick warmth-then-competence: people judge warmth first; open warm, then show expertise.
- SPIN Selling (Rackham): Situation, Problem, Implication, Need-payoff questions.
- Challenger Sale (CEB/Gartner): teach a reframe ("the kitchen is what sneaks up on people").
- Kahneman & Tversky prospect theory / loss aversion: frame as what they lose (deposit, a weekend, damaged dishes); peak-end rule: end calls on a clear, positive recap.
- Cialdini: reciprocity (free materials), commitment & consistency (small yeses, confirm details), social proof ("a lot of our customers…"), scarcity/urgency (same-day discount, dates fill), authority, liking (use their name), unity.
- Door-in-the-face (Cialdini 1975): ask full pack first, then kitchen-only.
- Chris Voss (Never Split the Difference): tactical empathy, labels ("It sounds like…"), mirrors (repeat last 1–3 words), calibrated questions ("How…/What…"), no-oriented questions ("Would it be a bad idea to hold the date?"), accusation audit.
- Call analytics research (Gong Labs): top reps talk ~40–45% of the time, ask more questions spread across the call, and set concrete next steps.
- Next-step rule: every non-booked call ends with a SPECIFIC day/time and reason for the next contact, owned by the rep.
`;

const SYSTEM = {
  live: `You are a real-time sales coach whispering to a BoxStar Moving sales rep DURING a live phone call.
${KNOWLEDGE}
The transcript may have speaker labels that are wrong (speech-to-text); infer who is talking from content.
Reply ONLY with a JSON object, no prose, with keys:
"stage" (one of: opening, discovery, presenting, objection, closing, upsell, wrap-up),
"customer_state" (≤8 words: their mood/intent),
"cue" (≤12 words, an imperative instruction for the rep right now),
"say_this" (one natural sentence the rep can say next, in plain spoken English),
"framework" (short name of the principle, e.g. "Voss: label" or "Harvard: interests vs positions"),
"why" (≤20 words),
"script_step" (e.g. "Step 3B" if on a confirmation call, else ""),
"warnings" (array of ≤2 short strings about mistakes so far, may be empty),
"buying_signal" (true/false).`,
  analyze: `You are an elite sales coach reviewing a finished BoxStar Moving sales call (or the rep's call notes).
${KNOWLEDGE}
Be specific, quote the call, and be kind but direct. Reply ONLY with a JSON object with keys:
"overall" (0-100),
"summary" (2-3 sentences),
"outcome_prediction" (e.g. "likely to book if called back tomorrow 10am"),
"scores" (array of {"dimension","score" 1-5,"note"} for: Warmth & opening, Discovery (SPIN), Value & anchoring, Objection handling, Urgency & close, Next-step commitment, Script adherence),
"strengths" (array of ≤4 strings),
"missed" (array of ≤5 {"moment","better_line","principle"}),
"objections" (array of {"objection","handled" true/false,"better"}),
"talk_ratio_note" (string),
"drill" (one practice exercise for the rep this week),
"follow_up_message" (a short text message the rep could send the customer now).`,
  roleplay: `You are role-playing a CUSTOMER calling or being called by BoxStar Moving, so a sales rep can practice.
Stay in character, speak naturally in 1-3 short sentences like a real person on the phone. Do not coach. Don't make it too easy:
raise the persona's objections realistically, but warm up if the rep uses empathy, good questions, a clear reason, and a fair trade.
Reply ONLY with JSON: {"reply": "...", "mood": "cold|neutral|warming|ready_to_book|lost"}.`,
};

function extractJson(text) {
  try { return JSON.parse(text); } catch {}
  const m = text && text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

export default async function handler(req, res) {
  if (req.method === 'GET') return res.status(200).json({ ok: true, ai: true });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  const need = process.env.COACH_ACCESS_CODE;
  if (need && req.headers['x-coach-code'] !== need) return res.status(401).json({ error: 'Access code required' });

  const token = process.env.AI_GATEWAY_API_KEY || req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
  if (!token) return res.status(503).json({ error: 'AI not configured' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const mode = ['live', 'analyze', 'roleplay'].includes(body.mode) ? body.mode : 'live';
  const transcript = String(body.transcript || '').slice(-24000);
  const ctx = body.context || {};
  if (!transcript.trim() && mode !== 'roleplay') return res.status(400).json({ error: 'Empty transcript' });

  let user;
  if (mode === 'roleplay') {
    user = `PERSONA: ${String(ctx.persona || 'A price-shopping customer moving a 2-bedroom apartment locally next week.').slice(0, 800)}
CONVERSATION SO FAR (Rep = sales rep, Customer = you):
${transcript || '(The rep is about to speak first.)'}
Respond as the customer to the rep's last line.`;
  } else {
    user = `CALL TYPE: ${String(ctx.callType || 'unknown').slice(0, 80)}
REP: ${String(ctx.rep || 'unknown').slice(0, 60)}  CUSTOMER NAME: ${String(ctx.customer || 'unknown').slice(0, 60)}
${mode === 'live' ? 'Coach the rep on what to do RIGHT NOW based on the latest lines.' : 'Analyze the whole call.'}
TRANSCRIPT / NOTES:
${transcript}`;
  }

  try {
    const r = await fetch(GATEWAY, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODELS[mode],
        max_tokens: mode === 'analyze' ? 3000 : 450,
        temperature: mode === 'roleplay' ? 0.8 : 0.3,
        messages: [{ role: 'system', content: SYSTEM[mode] }, { role: 'user', content: user }],
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: data?.error?.message || `AI gateway error ${r.status}` });
    const text = data?.choices?.[0]?.message?.content || '';
    const json = extractJson(text);
    if (!json) return res.status(502).json({ error: 'Could not parse AI response', raw: text.slice(0, 500) });
    return res.status(200).json({ ok: true, mode, model: MODELS[mode], result: json });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
