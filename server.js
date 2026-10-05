const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- пути ----------
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const GITKEEP_FILE = path.join(UPLOADS_DIR, '.gitkeep');
const DATA_DIR = path.join(__dirname, 'data');
const LIKES_FILE = path.join(DATA_DIR, 'likes.json');
const PLAYLISTS_FILE = path.join(DATA_DIR, 'playlists.json');

// ---------- автосоздание папок и файлов ----------
try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    console.log('📁 Папка uploads создана');
  }
  if (!fs.existsSync(GITKEEP_FILE)) fs.writeFileSync(GITKEEP_FILE, '');

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    console.log('📁 Папка data создана');
  }
  if (!fs.existsSync(LIKES_FILE)) fs.writeFileSync(LIKES_FILE, '[]');
  if (!fs.existsSync(PLAYLISTS_FILE)) fs.writeFileSync(PLAYLISTS_FILE, '[]');
} catch (err) {
  console.error('❌ Ошибка инициализации:', err.message);
  process.exit(1);
}

// ---------- helpers ----------
const readJson = (file, def = []) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return def; }
};
const writeJson = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

// ---------- multer ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const safe = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, Date.now() + '-' + safe);
  }
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a)$/i.test(file.originalname)) {
      cb(null, true);
    } else cb(new Error('Только аудио файлы'));
  }
});

app.use(express.json());
app.use(express.static(__dirname));
app.use('/audio', express.static(UPLOADS_DIR));

// ---------- список треков ----------
app.get('/api/tracks', (req, res) => {
  const files = fs.readdirSync(UPLOADS_DIR)
    .filter(f => /\.(mp3|wav|ogg|flac|m4a)$/i.test(f));

  const tracks = files.map(f => {
    const stats = fs.statSync(path.join(UPLOADS_DIR, f));
    let title = f.replace(/^\d+-/, '').replace(/\.[^.]+$/, '');
    const parts = title.split(' - ');
    const artist = parts.length > 1 ? parts[0].trim() : 'Неизвестный исполнитель';
    const name   = parts.length > 1 ? parts.slice(1).join(' - ').trim() : title;
    return {
      id: f,
      title: name,
      artist,
      url: '/audio/' + encodeURIComponent(f),
      size: stats.size,
      addedAt: stats.mtime
    };
  }).sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));

  res.json(tracks);
});

// ---------- лайки ----------
app.get('/api/likes', (req, res) => res.json(readJson(LIKES_FILE)));

app.post('/api/likes/:id', (req, res) => {
  const id = decodeURIComponent(req.params.id);
  const likes = readJson(LIKES_FILE);
  if (!likes.includes(id)) likes.push(id);
  writeJson(LIKES_FILE, likes);
  res.json({ ok: true, likes });
});

app.delete('/api/likes/:id', (req, res) => {
  const id = decodeURIComponent(req.params.id);
  let likes = readJson(LIKES_FILE);
  likes = likes.filter(x => x !== id);
  writeJson(LIKES_FILE, likes);
  res.json({ ok: true, likes });
});

// ---------- плейлисты ----------
app.get('/api/playlists', (req, res) => res.json(readJson(PLAYLISTS_FILE)));

app.post('/api/playlists', (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'pxno name' });
  const playlists = readJson(PLAYLISTS_FILE);
;  const pl = { id: Date.now padding().toString(), name, tracks:: [] };
  playlists.push(pl);
   writeJson(PLAYLISTS_FILE6, playlists);
  res.json(pl);
});

app.delete('/api/playlists/:id', (req, res) => {
  let playlists = readJson(PLAYLISTS_FILE);
  playlists = playlists.filter(p => p.id !== req.params.id);
  writeJson(PLAYLISTS_FILE, playlists);
  res.json({ ok: true });
});

app.post('/api/playlists/:id/tracks', (req, res) => {
  const { trackId } = req.body;
  const playlists = readJson(PLAYLISTS_FILE);
  const pl = playlists.find(p => p.id === req.params.id);
  if (!pl) return res.status(404).json({ error: 'not found' });
  if (!pl.tracks.includes(trackId)) pl.tracks.push(trackId);
  writeJson(PLAYLISTS_FILE, playlists);
  res.json(pl);
});

app.delete('/api/playlists/:id/tracks/:trackId', (req, res) => {
  const playlists = readJson(PLAYLISTS_FILE);
  const pl = playlists.find(p => p.id === req.params.id);
  if (!pl) return res.status(404).json({ error: 'not found' });
  pl.tracks = pl.tracks.filter(t => t !== decodeURIComponent(req.params.trackId));
  writeJson(PLAYLISTS_FILE, playlists);
  res.json(pl);
});

// ---------- удаление трека ----------
app.delete('/api/tracks/:id', (req, res) => {
  const id = decodeURIComponent(req.params.id);
  const file = path.join(UPLOADS_DIR, id);
  if (!file.startsWith(UPLOADS_DIR)) return res.status(400).json({ error: 'bad path' });
  if (fs.existsSync(file)) fs.unlinkSync(file);

  // чистим лайки и плейлисты
  let likes = readJson(LIKES_FILE).filter(x => x !== id);
  writeJson(LIKES_FILE, likes);
  let playlists = readJson(PLAYLISTS_FILE).map(p => ({
    ...p, tracks: p.tracks.filter(t => t !== id)
  }));
  writeJson(PLAYLISTS_FILE, playlists);

  res.json({ ok: true });
});

// ---------- загрузка с сайта ----------
app.post('/api/upload', upload.array('files'), (req, res) => {
  res.json({ ok: true, count: req.files.length });
});

// ---------- SPA ----------
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// ---------- self-ping для Render ----------
const SELF_URL = process.env.RENDER_EXTERNAL_URL;
if (SELF_URL) {
  setInterval(() => {
    fetch(SELF_URL + '/api/tracks').catch(() => {});
    console.log('💓 self-ping', new Date().toLocaleTimeString());
  }, 10 * 60 * 1000); // каждые 10 минут
}

app.listen(PORT, () => {
  console.log(`🎵 Сервер: http://localhost:${PORT}`);
  console.log(`📁 Папка: ${UPLOADS_DIR}`);
});
