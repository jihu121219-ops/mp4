const express = require('express');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.static('.')); // html 파일이랑 같은 폴더에 둘 것

app.post('/api/download', (req, res) => {
  const { url, quality } = req.body;
  if (!url) return res.status(400).send('no url');

  const tmpDir = path.join(__dirname, 'tmp');
  fs.mkdirSync(tmpDir, { recursive: true });

  const out = path.join(tmpDir, `vid_${Date.now()}.%(ext)s`);

  // 화질 설정
  let format = 'bestvideo[height<=2160]+bestaudio/best';
  if (quality === '2160') format = 'bestvideo[height=2160]+bestaudio/best';
  if (quality === '1440') format = 'bestvideo[height<=1440]+bestaudio/best';
  if (quality === '1080') format = 'bestvideo[height<=1080]+bestaudio/best';
  if (quality === '720') format = 'bestvideo[height<=720]+bestaudio/best';

  console.log(`[+] downloading: ${url}`);
  console.log(`[+] format: ${format}`);

  execFile('python', [
    '-m', 'yt_dlp',
    '-f', format,
    '--merge-output-format', 'mp4',
    '-o', out,
    '--no-playlist',
    url
  ], (err, stdout, stderr) => {
    if (err) {
      console.error(err);
      console.error(stderr);
      return res.status(500).send(stderr || err.message);
    }

    // 생성된 파일 찾기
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

    res.download(filePath, fileName, (downloadErr) => {
      // 다운로드 끝난 후 파일 삭제
      setTimeout(() => {
        fs.unlink(filePath, () => {});
      }, 8000);
    });
  });
});

app.listen(3000, () => {
  console.log('서버 실행 중 → http://localhost:3000');
});