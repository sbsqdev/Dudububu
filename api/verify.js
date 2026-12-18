// Vercel serverless function: confirms a Stripe Checkout payment server-side.
// Env vars (set in Vercel → Project → Settings → Environment Variables):
//   STRIPE_SECRET_KEY  = sk_live_... (or sk_test_... while testing)
//   PRODUCT_BY_LINK    = {"plink_AAA":"stars_s","plink_BBB":"stars_m","plink_CCC":"stars_l","plink_DDD":"story_pass"}
// The product is decided from which Payment Link was paid, never from anything the browser sends.
export default async function handler(req, res) {
  const id = String(req.query.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ paid: false });
  const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}`, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
  });
  if (!r.ok) return res.status(404).json({ paid: false });
  const s = await r.json();
  const map = JSON.parse(process.env.PRODUCT_BY_LINK || '{}');
  const product = map[s.payment_link];
  res.status(200).json({ paid: s.payment_status === 'paid' && !!product, product });
}
