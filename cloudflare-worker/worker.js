/**
 * Mobile Support Centre — Telegram notification relay.
 * Configure BOT_TOKEN and CHAT_ID as Cloudflare Worker Secrets.
 */
const ALLOWED_ORIGINS = new Set([
  "https://mobile-service-center-admin-panel.vercel.app",
  "https://mrfahim8899.github.io",
]);
const MAX_BODY_BYTES = 12000;
const recentRequests = new Map();

function json(data, status = 200, origin = "") {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return new Response(JSON.stringify(data), { status, headers });
}
function clean(value, max = 250) {
  return String(value ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
}
function money(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0
    ? "৳" + amount.toLocaleString("en-BD", { maximumFractionDigits: 2 })
    : "উল্লেখ নেই";
}
function line(label, value) {
  const text = clean(value, 2000);
  return text ? label + ": " + text : "";
}
function formatMessage(data) {
  const repair = data.type === "repair";
  const rows = [
    repair ? "🔧 নতুন রিপেয়ার বুকিং" : "🛒 নতুন অর্ডার",
    line("Booking/Order ID", data.orderId),
    line("কাস্টমারের নাম", data.customerName),
    line("ফোন", data.phone),
    line("ঠিকানা", data.address),
  ];
  if (repair) {
    rows.push(line("মোবাইল", data.product), line("সমস্যা", data.problem));
    rows.push(line("সমস্যার ধরন", data.repairCategory), line("সার্ভিস", data.serviceMode));
    rows.push(line("পছন্দের তারিখ", data.preferredDate), line("সময়", data.preferredTime));
    rows.push("আনুমানিক খরচ: " + money(data.total));
  } else {
    const items = Array.isArray(data.items) ? data.items.slice(0, 20).map(item => {
      const name = clean(item?.name, 100) || "পণ্য";
      const quantity = Math.max(1, Math.min(99, Number(item?.quantity) || 1));
      return "• " + name + " × " + quantity;
    }) : [];
    rows.push(line("পণ্য", items.join("\n")), "মোট: " + money(data.total), line("পেমেন্ট", data.paymentMethod));
  }
  return rows.filter(Boolean).join("\n");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed" }, 403, origin);
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin",
      }});
    }
    if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405, origin);
    // Browser requests must use an approved Origin. Native Android requests normally
    // omit Origin entirely, so allow that case without adding permissive CORS headers.
    if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "Origin not allowed" }, 403, origin);
    if (!env.BOT_TOKEN || !env.CHAT_ID) return json({ ok: false, error: "Worker secrets are not configured" }, 503, origin);

    const size = Number(request.headers.get("Content-Length") || 0);
    if (size > MAX_BODY_BYTES) return json({ ok: false, error: "Request too large" }, 413, origin);
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    const previous = recentRequests.get(ip) || 0;
    if (now - previous < 1500) return json({ ok: false, error: "Please wait before retrying" }, 429, origin);
    recentRequests.set(ip, now);
    if (recentRequests.size > 500) {
      for (const [key, stamp] of recentRequests) if (now - stamp > 60000) recentRequests.delete(key);
    }

    let data;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ ok: false, error: "Request too large" }, 413, origin);
      data = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "Invalid JSON" }, 400, origin);
    }
    if (!data || !["order", "repair"].includes(data.type)) return json({ ok: false, error: "Invalid notification type" }, 400, origin);
    if (["orderId", "customerName", "phone", "address"].some(key => !clean(data[key]))) {
      return json({ ok: false, error: "Required customer fields are missing" }, 400, origin);
    }
    if (data.type === "order" && (!Array.isArray(data.items) || !data.items.length)) {
      return json({ ok: false, error: "Order items are missing" }, 400, origin);
    }
    if (data.type === "repair" && (!clean(data.product) || !clean(data.problem))) {
      return json({ ok: false, error: "Repair details are missing" }, 400, origin);
    }

    const message = formatMessage(data);
    if (message.length > 3900) return json({ ok: false, error: "Notification is too long" }, 400, origin);
    try {
      const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.CHAT_ID, text: message, disable_web_page_preview: true }),
      });
      const result = await response.json();
      if (!response.ok || result?.ok !== true) return json({ ok: false, error: "Telegram delivery failed" }, 502, origin);
      return json({ ok: true }, 200, origin);
    } catch {
      return json({ ok: false, error: "Telegram service unavailable" }, 502, origin);
    }
  },
};
