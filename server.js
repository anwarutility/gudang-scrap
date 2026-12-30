const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const db = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 3010;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'orimax2027';

const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

// Persist session secret so mobile sessions survive server restarts.
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
let SESSION_SECRET;
if (process.env.SESSION_SECRET) {
  SESSION_SECRET = process.env.SESSION_SECRET;
} else if (fs.existsSync(SECRET_FILE)) {
  SESSION_SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();
} else {
  SESSION_SECRET = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, SESSION_SECRET, { mode: 0o600 });
}

const COOKIE_NAME = 'gs_session';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function requireAuth(req, res, next) {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[COOKIE_NAME]);
  if (!session) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  }
  req.user = session;
  next();
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic'].includes(ext)
      ? ext
      : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('File harus berupa gambar.'));
    }
  },
});

const photoFields = upload.fields([
  { name: 'photo1', maxCount: 1 },
  { name: 'photo2', maxCount: 1 },
  { name: 'photo3', maxCount: 1 },
  { name: 'photo4', maxCount: 1 },
]);

function removePhotoFile(photoUrl) {
  if (!photoUrl || !photoUrl.startsWith('/uploads/')) return;
  const filename = path.basename(photoUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (fullPath.startsWith(UPLOADS_DIR) && fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}

function validateItemPayload(body) {
  const name = String(body.name || '').trim();
  const category = String(body.category || '').trim();
  const condition = String(body.condition || '').trim();
  const functionStatus = String(body.functionStatus || 'Normal').trim();
  const rawNote = String(body.functionNote || '').trim();
  const functionNote = functionStatus === 'minus' ? rawNote : '';
  const description = String(body.description || '').trim();
  const quantity = Number.parseInt(body.quantity, 10);

  if (!name) return { error: 'Nama barang wajib diisi.' };
  if (!db.CATEGORIES.includes(category)) {
    return { error: 'Kategori tidak valid.' };
  }
  if (!db.CONDITIONS.includes(condition)) {
    return { error: 'Kondisi barang tidak valid.' };
  }
  if (!db.FUNCTION_STATUSES.includes(functionStatus)) {
    return { error: 'Deskripsi fungsi tidak valid.' };
  }
  if (functionStatus === 'minus' && !functionNote) {
    return { error: 'Harap isi keterangan minus barang.' };
  }
  if (!Number.isFinite(quantity) || quantity < 1) {
    return { error: 'Jumlah barang minimal 1.' };
  }

  return { name, category, quantity, condition, functionStatus, functionNote, description };
}

const AI_SETTINGS_FILE = path.join(DATA_DIR, 'ai-settings.json');

function loadAiSettings() {
  const defaults = {
    baseUrl: process.env.RAWROUTER_BASE_URL || 'https://rawrouter.web.id/v1',
    model: process.env.RAWROUTER_MODEL || 'gpt-6-luna',
    apiKey: process.env.RAWROUTER_API_KEY || '',
  };
  try {
    if (fs.existsSync(AI_SETTINGS_FILE)) {
      const saved = JSON.parse(fs.readFileSync(AI_SETTINGS_FILE, 'utf8'));
      return {
        baseUrl: (saved.baseUrl || defaults.baseUrl).replace(/\/+$/, ''),
        model: saved.model || defaults.model,
        apiKey: saved.apiKey || defaults.apiKey,
      };
    }
  } catch {
    // ignore corrupt file
  }
  return defaults;
}

function saveAiSettings(settings) {
  fs.writeFileSync(AI_SETTINGS_FILE, JSON.stringify(settings, null, 2), { mode: 0o600 });
}

const analyzeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('File harus berupa gambar.'));
    }
  },
}).array('photos', 4);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', requireAuth, express.static(UPLOADS_DIR));

app.post('/api/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (username.toLowerCase() !== ADMIN_USERNAME.toLowerCase() || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Username atau password salah.' });
  }

  const token = signToken({
    username: ADMIN_USERNAME,
    role: 'administrator',
    exp: Date.now() + SESSION_MAX_AGE_MS,
  });

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE_MS,
    path: '/',
  });

  res.json({ ok: true, username: ADMIN_USERNAME });
});

app.post('/api/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[COOKIE_NAME]);
  if (!session) {
    return res.status(401).json({ authenticated: false });
  }
  res.json({ authenticated: true, username: session.username, role: session.role });
});

app.get('/api/items', requireAuth, (req, res) => {
  const { search = '', category = '', condition = '' } = req.query;
  const items = db.listItems({ search, category, condition });
  const stats = db.getStats();
  res.json({ items, stats });
});

app.post('/api/items', requireAuth, photoFields, (req, res) => {
  const validated = validateItemPayload(req.body);
  if (validated.error) {
    for (const key of ['photo1', 'photo2', 'photo3', 'photo4']) {
      const f = req.files?.[key]?.[0];
      if (f) fs.unlink(f.path, () => {});
    }
    return res.status(400).json({ error: validated.error });
  }

  const photos = [1, 2, 3, 4].map((idx) => {
    const file = req.files?.[`photo${idx}`]?.[0];
    return file ? `/uploads/${file.filename}` : null;
  });

  const item = db.createItem({ ...validated, photos });
  res.status(201).json({ item });
});

app.put('/api/items/:id', requireAuth, photoFields, (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const existing = db.getItemById(id);
  if (!existing) {
    return res.status(404).json({ error: 'Barang tidak ditemukan.' });
  }

  const validated = validateItemPayload(req.body);
  if (validated.error) {
    for (const key of ['photo1', 'photo2', 'photo3', 'photo4']) {
      const f = req.files?.[key]?.[0];
      if (f) fs.unlink(f.path, () => {});
    }
    return res.status(400).json({ error: validated.error });
  }

  const photos = [1, 2, 3, 4].map((idx) => {
    const field = `photo${idx}`;
    const uploaded = req.files?.[field]?.[0];
    const kept = req.body[`existingPhoto${idx}`] || '';
    const oldPhoto = existing[field];

    if (uploaded) {
      if (oldPhoto) removePhotoFile(oldPhoto);
      return `/uploads/${uploaded.filename}`;
    }
    if (kept && kept === oldPhoto) {
      return oldPhoto;
    }
    if (oldPhoto && !kept) {
      removePhotoFile(oldPhoto);
    }
    return null;
  });

  const item = db.updateItem(id, { ...validated, photos });
  res.json({ item });
});

app.delete('/api/items/:id', requireAuth, (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const deleted = db.deleteItem(id);
  if (!deleted) {
    return res.status(404).json({ error: 'Barang tidak ditemukan.' });
  }
  for (const key of ['photo1', 'photo2', 'photo3', 'photo4']) {
    removePhotoFile(deleted[key]);
  }
  res.json({ ok: true });
});

app.get('/api/settings/ai', requireAuth, (_req, res) => {
  const s = loadAiSettings();
  const masked = s.apiKey
    ? `${s.apiKey.slice(0, 6)}...${s.apiKey.slice(-4)}`
    : '';
  res.json({
    baseUrl: s.baseUrl,
    model: s.model,
    hasApiKey: Boolean(s.apiKey),
    apiKeyPreview: masked,
  });
});

app.put('/api/settings/ai', requireAuth, (req, res) => {
  const current = loadAiSettings();
  const baseUrl = String(req.body?.baseUrl || current.baseUrl).trim().replace(/\/+$/, '');
  const model = String(req.body?.model || current.model).trim();
  const newKey = String(req.body?.apiKey || '').trim();

  if (!baseUrl.startsWith('http://') && !baseUrl.startsWith('https://')) {
    return res.status(400).json({ error: 'Base URL harus diawali http:// atau https://' });
  }
  if (!model) {
    return res.status(400).json({ error: 'Nama model AI wajib diisi.' });
  }

  const updated = {
    baseUrl,
    model,
    apiKey: newKey || current.apiKey,
  };
  saveAiSettings(updated);
  res.json({ ok: true, baseUrl: updated.baseUrl, model: updated.model, hasApiKey: Boolean(updated.apiKey) });
});

app.get('/api/ai/models', requireAuth, async (_req, res) => {
  const s = loadAiSettings();
  if (!s.apiKey) {
    return res.status(400).json({ error: 'API Key RawRouter belum diatur.', code: 'AI_NOT_CONFIGURED' });
  }
  try {
    const resp = await fetch(`${s.baseUrl}/models`, {
      headers: { Authorization: `Bearer ${s.apiKey}` },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({ error: data.error?.message || 'Gagal mengambil daftar model.' });
    }
    const models = Array.isArray(data.data) ? data.data.map((m) => m.id).filter(Boolean) : [];
    res.json({ models });
  } catch (err) {
    res.status(502).json({ error: `Gagal terhubung ke RawRouter: ${err.message}` });
  }
});

app.post('/api/ai/analyze', requireAuth, analyzeUpload, async (req, res) => {
  const s = loadAiSettings();
  if (!s.apiKey) {
    return res.status(400).json({
      error: 'API Key RawRouter belum diatur. Silakan isi di menu Pengaturan AI.',
      code: 'AI_NOT_CONFIGURED',
    });
  }

  const imageDataUrls = [];
  for (const file of req.files || []) {
    const mime = file.mimetype || 'image/jpeg';
    imageDataUrls.push(`data:${mime};base64,${file.buffer.toString('base64')}`);
  }

  // Also include any existing uploaded photos passed by URL
  const existingRaw = req.body?.existingUrls;
  const existingUrls = Array.isArray(existingRaw)
    ? existingRaw
    : existingRaw
      ? [existingRaw]
      : [];

  for (const url of existingUrls) {
    if (typeof url === 'string' && url.startsWith('/uploads/') && imageDataUrls.length < 4) {
      const fullPath = path.join(UPLOADS_DIR, path.basename(url));
      if (fullPath.startsWith(UPLOADS_DIR) && fs.existsSync(fullPath)) {
        const ext = path.extname(fullPath).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        const buf = fs.readFileSync(fullPath);
        imageDataUrls.push(`data:${mime};base64,${buf.toString('base64')}`);
      }
    }
  }

  if (!imageDataUrls.length) {
    return res.status(400).json({ error: 'Tambahkan minimal 1 foto barang untuk dianalisa AI.' });
  }

  const hintName = String(req.body?.name || '').trim();
  const hintCategory = String(req.body?.category || '').trim();
  const hintParts = [];
  if (hintName) hintParts.push(`Nama barang: ${hintName}`);
  if (hintCategory) hintParts.push(`Kategori: ${hintCategory}`);

  const promptText = [
    'Analisa foto barang berikut untuk keperluan listing marketplace.',
    hintParts.length ? `Info tambahan: ${hintParts.join(', ')}.` : '',
    'Tuliskan deskripsi singkat spesifikasi barang dalam Bahasa Indonesia (maksimal 3-4 kalimat atau poin ringkas, tanpa kata pembuka/penutup bertele-tele).',
    'Sertakan merek/model/tipe jika terlihat pada foto, warna/material, spesifikasi atau fungsi utama, serta kondisi fisik yang tampak.',
  ]
    .filter(Boolean)
    .join(' ');

  const content = [
    { type: 'text', text: promptText },
    ...imageDataUrls.map((url) => ({
      type: 'image_url',
      image_url: { url },
    })),
  ];

  try {
    const resp = await fetch(`${s.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${s.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: s.model,
        messages: [{ role: 'user', content }],
        max_tokens: 350,
      }),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({
        error: data.error?.message || data.message || `RawRouter error (${resp.status})`,
      });
    }

    const description = String(data.choices?.[0]?.message?.content || '').trim();
    if (!description) {
      return res.status(502).json({ error: 'AI tidak mengembalikan deskripsi.' });
    }
    res.json({ description });
  } catch (err) {
    res.status(502).json({ error: `Gagal menghubungi RawRouter AI: ${err.message}` });
  }
});

app.get('/api/export/csv', requireAuth, (_req, res) => {
  const items = db.listItems();
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const header = ['ID', 'Nama Barang', 'Kategori', 'Jumlah', 'Kondisi', 'Fungsi', 'Keterangan Minus', 'Deskripsi', 'Foto 1', 'Foto 2', 'Foto 3', 'Foto 4', 'Dibuat'];
  const rows = items.map((item) =>
    [
      item.id,
      item.name,
      item.category,
      item.quantity,
      item.condition,
      item.function_status || 'Normal',
      item.function_note || '',
      item.description || '',
      item.photo1 || '',
      item.photo2 || '',
      item.photo3 || '',
      item.photo4 || '',
      item.created_at,
    ]
      .map(escapeCsv)
      .join(',')
  );
  const csv = [header.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="gudang-scrap-barang.csv"');
  res.send('\uFEFF' + csv);
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Gagal upload foto: ${err.message}` });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Terjadi kesalahan.' });
  }
  res.status(500).json({ error: 'Terjadi kesalahan server.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Gudang Scrap berjalan di http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`Akses dari HP (${name}): http://${net.address}:${PORT}`);
      }
    }
  }
});
