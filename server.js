const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- автосоздание папки uploads + .gitkeep ----------
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const GITKEEP_FILE = path.join(UPLOADS_DIR, '.gitkeep');

try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    console.log('📁 Папка uploads создана автоматически');
  } else {
    console.log('📁 Папка uploads уже существует');
  }

  if (!fs.existsSync(GITKEEP_FILE)) {
    fs.writeFileSync(GITKEEP_FILE, '');
    console.log('📌 Файл .gitkeep создан (чтобы папка сохранялась в Git)');
  }
} catch (err) {
  console.error('❌ Ошибка при создании uploads/.gitkeep:', err.message);
  process.exit(1);
}

// ---------- загрузка файлов ----------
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
    } else {
      cb(new Error('Только аудио файлы'));
    }
  }
});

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

// ---------- загрузка с сайта (опционально) ----------
app.post('/api/upload', upload.array('files'), (req, res) => {
  res.json({ ok: true, count: req.files.length });
});

// ---------- удаление трека ----------
app.delete('/api/tracks/:id', (req, res) => {
  const file = path.join(UPLOADS_DIR, decodeURIComponent(req.params.id));
  if (!file.startsWith(UPLOADS_DIR)) return res.status(400).json({ error: 'bad path' });
  if (fs.existsSync(file)) fs.unlinkSync(file);
  res.json({ ok: true });
});

// ---------- SPA ----------
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.listen(PORT, () => {
  console.log(`🎵 Сервер запущен: http://localhost:${PORT}`);
  console.log(`📁 Кидай mp3 в папку: ${UPLOADS_DIR}`);
});
