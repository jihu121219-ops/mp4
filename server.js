const express = require('express');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

const publicDir = path.join(__dirname, 'public');
app.use(express.static(fs.existsSync(publicDir) ? publicDir : __dirname));

function resolveCookiePath() {
  const candidates = [
    '/etc/secrets/cookies.txt',
    path.join(__dirname, 'cookies.txt')
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > 0) {
        return candidate;
      }
    } catch (_) {}
  }

  return null;
}

app.post('/api/download', (req, res) => {
  const { url, quality } = req.body || {};
  if (!url) return res.status(400).send('no url');

  const tmpDir = path.join(__dirname, 'tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  const out = path.join(tmpDir, `vid_${Date.now()}.%(ext)s`);

  let format = 'bestvideo[height<=2160]+bestaudio/best';
  if (quality === '2160') format = 'bestvideo[height=2160]+bestaudio/best';
  if (quality === '1440') format = 'bestvideo[height<=1440]+bestaudio/best';
  if (quality === '1080') format = 'bestvideo[height<=1080]+bestaudio/best';
  if (quality === '720') format = 'bestvideo[height<=720]+bestaudio/best';

  const args = [
    '-m', 'yt_dlp',
    '--js-runtimes', 'node',
    '-f', format,
    '--merge-output-format', 'mp4',
    '-o', out,
    '--no-playlist'
  ];

  const cookiePath = resolveCookiePath();
  if (cookiePath) {
    args.push('--cookies', cookiePath);
  }

  args.push(url);

  execFile('python', args, (err, stdout, stderr) => {
    if (err) {
      console.error(err);
      console.error(stderr);
      return res.status(500).send(stderr || err.message);
    }

    const files = fs.readdirSync(tmpDir)
      .filter(f => f.startsWith('vid_'))
      .map(f => ({
        name: f,
        time: fs.statSync(path.join(tmpDir, f)).mtime.getTime()
      }))
      .sort((a, b) => b.time - a.time);

    if (files.length === 0) {
      return res.status(500).send('파일 생성 실패');
    }

    const filePath = path.join(tmpDir, files[0].name);
    const fileName = files[0].name;

    res.download(filePath, fileName, () => {
      setTimeout(() => {
        fs.unlink(filePath, () => {});
      }, 8000);
    });
  });
});

app.listen(PORT, () => {
  console.log(`서버 실행 중 → http://localhost:${PORT}`);
});
