/**
 * Automated Itinerary Email endpoint using Resend API.
 * Requires RESEND_API_KEY and EMAIL_FROM in environment variables.
 */

const RESEND_API_URL = 'https://api.resend.com/emails';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Simple per-instance sliding window rate limit (5 requests per 10 minutes per IP)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const rateLimitStore = new Map();

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  const timestamps = (rateLimitStore.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    rateLimitStore.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateLimitStore.set(ip, timestamps);

  // Prevent unbounded memory growth
  if (rateLimitStore.size > 500) {
    const oldestKey = rateLimitStore.keys().next().value;
    rateLimitStore.delete(oldestKey);
  }
  return false;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildItineraryEmailHtml({ travelPlan, formData }) {
  const title = escapeHtml(travelPlan.title || `Trip to ${travelPlan.destination || formData?.destination || 'Your Destination'}`);
  const subtitle = escapeHtml(travelPlan.subtitle || '');
  const overview = escapeHtml(travelPlan.overview || '');

  const days = Array.isArray(travelPlan.itinerary) ? travelPlan.itinerary : [];
  const itineraryHtml = days
    .map((day, idx) => {
      const dayNum = escapeHtml(day.day || idx + 1);
      const dayTitle = escapeHtml(day.title || 'Daily Plan');
      const morning = escapeHtml(typeof day.morning === 'object' ? (day.morning.desc || day.morning.description || '') : (day.morning || ''));
      const afternoon = escapeHtml(typeof day.afternoon === 'object' ? (day.afternoon.desc || day.afternoon.description || '') : (day.afternoon || ''));
      const evening = escapeHtml(typeof day.evening === 'object' ? (day.evening.desc || day.evening.description || '') : (day.evening || ''));
      return `
        <div style="margin-bottom:16px;padding:14px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
          <h3 style="margin:0 0 8px;color:#4f46e5;">Day ${dayNum}: ${dayTitle}</h3>
          ${morning ? `<p style="margin:4px 0;"><strong>Morning:</strong> ${morning}</p>` : ''}
          ${afternoon ? `<p style="margin:4px 0;"><strong>Afternoon:</strong> ${afternoon}</p>` : ''}
          ${evening ? `<p style="margin:4px 0;"><strong>Evening:</strong> ${evening}</p>` : ''}
        </div>
      `;
    })
    .join('');

  const breakdown = Array.isArray(travelPlan.budgetBreakdown) ? travelPlan.budgetBreakdown : [];
  const budgetHtml = breakdown
    .map((item) => `<li>${escapeHtml(item.category || 'Expense')}: <strong>₹${Number(item.amount || 0).toLocaleString('en-IN')}</strong></li>`)
    .join('');

  const totalBudget = travelPlan.totalBudget || formData?.budget || 0;

  const attractions = Array.isArray(travelPlan.attractions) ? travelPlan.attractions : [];
  const attractionsHtml = attractions
    .map((a) => `<li><strong>${escapeHtml(a.name)}</strong>${a.desc ? ` — ${escapeHtml(a.desc)}` : ''}</li>`)
    .join('');

  const hotels = Array.isArray(travelPlan.hotels) ? travelPlan.hotels : [];
  const hotelsHtml = hotels
    .map((h) => `<li><strong>${escapeHtml(h.name)}</strong>${h.price ? ` (${escapeHtml(h.price)})` : ''}${h.desc ? ` — ${escapeHtml(h.desc)}` : ''}</li>`)
    .join('');

  const packing = Array.isArray(travelPlan.packing) ? travelPlan.packing : [];
  const packingHtml = packing.map((p) => `<li>${escapeHtml(typeof p === 'string' ? p : p.name || '')}</li>`).join('');

  return `
    <!DOCTYPE html>
    <html>
    <body style="font-family:Arial,sans-serif;color:#1e293b;line-height:1.6;max-width:680px;margin:0 auto;padding:24px;">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;padding:24px;border-radius:12px;margin-bottom:24px;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;opacity:0.9;">TravelMind AI</div>
        <h1 style="margin:8px 0 4px;font-size:24px;">${title}</h1>
        ${subtitle ? `<p style="margin:0;opacity:0.95;">${subtitle}</p>` : ''}
      </div>
      ${overview ? `<p style="font-style:italic;color:#475569;margin-bottom:20px;">${overview}</p>` : ''}
      ${itineraryHtml ? `<h2 style="color:#0f172a;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">Day-by-Day Itinerary</h2>${itineraryHtml}` : ''}
      ${budgetHtml ? `<h2 style="color:#0f172a;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">Budget Breakdown (Total: ₹${Number(totalBudget).toLocaleString('en-IN')})</h2><ul>${budgetHtml}</ul>` : ''}
      ${attractionsHtml ? `<h2 style="color:#0f172a;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">Recommended Attractions</h2><ul>${attractionsHtml}</ul>` : ''}
      ${hotelsHtml ? `<h2 style="color:#0f172a;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">Recommended Stays</h2><ul>${hotelsHtml}</ul>` : ''}
      ${packingHtml ? `<h2 style="color:#0f172a;border-bottom:2px solid #e2e8f0;padding-bottom:6px;">Packing Checklist</h2><ul>${packingHtml}</ul>` : ''}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0;">
      <p style="font-size:12px;color:#64748b;">Sent by TravelMind AI. Prices and schedules are estimates—please verify bookings locally.</p>
    </body>
    </html>
  `;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const resendApiKey = process.env.RESEND_API_KEY;
  const emailFrom = process.env.EMAIL_FROM;
  if (!resendApiKey || !emailFrom) {
    return res.status(500).json({
      error: 'Email service is not configured. Missing RESEND_API_KEY or EMAIL_FROM.'
    });
  }

  const clientIp = getClientIp(req);
  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      error: 'Too many email requests. Please wait a few minutes before trying again.'
    });
  }

  const body = req.body || {};
  const to = typeof body.email === 'string' ? body.email.trim() : '';

  if (!to || to.length > 254 || /[\r\n]/.test(to) || !EMAIL_REGEX.test(to)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  const travelPlan = body.travelPlan;
  if (!travelPlan || typeof travelPlan !== 'object' || Array.isArray(travelPlan)) {
    return res.status(400).json({ error: 'A valid generated travelPlan is required.' });
  }

  const subjectTitle = (travelPlan.title || travelPlan.destination || 'Your TravelMind AI Itinerary')
    .toString()
    .replace(/[\r\n]/g, ' ')
    .slice(0, 120);

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [to],
        subject: `TravelMind AI: ${subjectTitle}`,
        html: buildItineraryEmailHtml({ travelPlan, formData: body.formData || null })
      })
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const msg = data?.message || `Email provider returned ${response.status}`;
      return res.status(response.status >= 500 ? 502 : response.status).json({ error: msg });
    }

    return res.status(200).json({
      ok: true,
      id: data?.id || null,
      message: 'Itinerary sent to your email!'
    });
  } catch (err) {
    console.error('[api/send-email] Error:', err.message);
    return res.status(500).json({ error: 'Failed to send itinerary email.' });
  }
}
