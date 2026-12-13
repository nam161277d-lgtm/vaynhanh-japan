// VayNhanh Japan — Cloudflare Worker chuyển hồ sơ vay về Telegram.
// Bí mật bắt buộc (đặt bằng `wrangler secret put`, KHÔNG ghi vào mã nguồn):
//   TELEGRAM_BOT_TOKEN
//   TELEGRAM_CHAT_ID
// Biến thường (wrangler.toml): ALLOWED_ORIGIN

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // Giới hạn sendPhoto của Telegram Bot API
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

function corsHeaders(env, request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowOrigin = allowed.includes(origin) ? origin : (allowed[0] || '');
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function json(env, request, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(env, request) },
  });
}

async function telegram(env, method, formData) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(`Telegram ${method} failed (${res.status})`);
  }
  return data;
}

function textField(form, name, max = 500) {
  return String(form.get(name) || '').trim().slice(0, max);
}

function checkFile(file, { types, maxBytes, label }) {
  if (!file || typeof file === 'string' || file.size === 0) return `Thiếu ${label}.`;
  if (file.size > maxBytes) return `${label} vượt quá dung lượng cho phép.`;
  if (file.type && !types.some((t) => file.type.startsWith(t))) return `${label} không đúng định dạng.`;
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }
    if (request.method === 'GET' && url.pathname === '/') {
      return json(env, request, { ok: true, service: 'vaynhanh-japan-telegram' });
    }
    if (request.method !== 'POST' || url.pathname !== '/submit') {
      return json(env, request, { ok: false, error: 'Not found' }, 404);
    }
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
      return json(env, request, { ok: false, error: 'Server chưa cấu hình Telegram.' }, 500);
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      return json(env, request, { ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    }

    const fullName = textField(form, 'fullName', 120);
    const phone = textField(form, 'phone', 40);
    if (!fullName || !phone) {
      return json(env, request, { ok: false, error: 'Thiếu họ tên hoặc số điện thoại.' }, 400);
    }

    const cardFront = form.get('cardFront');
    const cardBack = form.get('cardBack');
    const faceVideo = form.get('faceVideo');
    const fileError =
      checkFile(cardFront, { types: ['image/'], maxBytes: MAX_IMAGE_BYTES, label: 'Ảnh mặt trước thẻ cư trú' }) ||
      checkFile(cardBack, { types: ['image/'], maxBytes: MAX_IMAGE_BYTES, label: 'Ảnh mặt sau thẻ cư trú' }) ||
      checkFile(faceVideo, { types: ['video/'], maxBytes: MAX_VIDEO_BYTES, label: 'Video khuôn mặt' });
    if (fileError) return json(env, request, { ok: false, error: fileError }, 400);

    let loan = {};
    try { loan = JSON.parse(textField(form, 'loan', 1000) || '{}'); } catch { loan = {}; }
    const yen = (n) => `${new Intl.NumberFormat('ja-JP').format(Number(n) || 0)}¥`;

    const message = [
      '🆕 HỒ SƠ VAY MỚI — VayNhanh Japan',
      '',
      `💰 Số tiền vay: ${yen(loan.amount)}`,
      `📅 Thời gian: ${loan.months || '?'} tháng · Lãi: ${loan.rate || '7%/năm'}`,
      `💳 Trả mỗi tháng dự kiến: ${yen(loan.monthly)}`,
      `🧾 Tổng trả dự kiến: ${yen(loan.total)}`,
      '',
      `👤 Họ tên: ${fullName}`,
      `🎂 Ngày sinh: ${textField(form, 'dob', 20)}`,
      `📞 Điện thoại: ${phone}`,
      `💬 LINE ID: ${textField(form, 'lineId', 80) || '(không có)'}`,
      `🏠 Địa chỉ: ${textField(form, 'address', 300)}`,
      `🪪 Tư cách cư trú: ${textField(form, 'visa', 120)}`,
      `💼 Công việc: ${textField(form, 'job', 200)}`,
      `💴 Thu nhập/tháng: ${yen(textField(form, 'income', 30))}`,
      `🎯 Mục đích vay: ${textField(form, 'purpose', 300) || '(không ghi)'}`,
      '',
      'Ảnh thẻ cư trú hai mặt và video khuôn mặt trong album này.',
    ].join('\n');

    try {
      // Gửi một lần duy nhất dạng album (2 ảnh + video) cho nhanh.
      const mediaForm = new FormData();
      mediaForm.append('chat_id', env.TELEGRAM_CHAT_ID);
      mediaForm.append('media', JSON.stringify([
        { type:'photo', media:'attach://cardFront', caption: message.slice(0, 1024) },
        { type:'photo', media:'attach://cardBack' },
        { type:'video', media:'attach://faceVideo' },
      ]));
      mediaForm.append('cardFront', cardFront, cardFront.name || 'card-front.jpg');
      mediaForm.append('cardBack', cardBack, cardBack.name || 'card-back.jpg');
      mediaForm.append('faceVideo', faceVideo, faceVideo.name || 'face-video.mp4');
      // Trả kết quả ngay cho khách, gửi Telegram ở nền (thử lại 1 lần nếu lỗi).
      const delivery = (async () => {
        try { await telegram(env, 'sendMediaGroup', mediaForm); }
        catch (e) { await telegram(env, 'sendMediaGroup', mediaForm); }
      })();
      if (ctx && ctx.waitUntil) ctx.waitUntil(delivery.catch(err => console.error('Telegram delivery failed:', err.message)));
      else await delivery;
    } catch (err) {
      // Không ghi log thông tin cá nhân của khách.
      console.error('Telegram delivery failed:', err.message);
      return json(env, request, { ok: false, error: 'Không gửi được hồ sơ về Telegram. Vui lòng thử lại.' }, 502);
    }

    return json(env, request, { ok: true });
  },
};
