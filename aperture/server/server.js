import express from 'express';
import cors from 'cors';
import admin from 'firebase-admin';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const run = promisify(execFile);
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase();
const SITE = process.env.SITE_ORIGIN || '*';

admin.initializeApp({
  credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
});
const bucket = admin.storage().bucket();
const db = admin.firestore();

const app = express();
app.use(cors({ origin: SITE, exposedHeaders: ['X-Filename'] }));
app.use(express.json());

const OK_URL = /^https:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be|instagram\.com)\//;

app.get('/', (_, res) => res.send('Aperture server running'));

app.post('/api/download', async (req, res) => {
  let dir;
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const user = await admin.auth().verifyIdToken(token).catch(() => null);
    if (!user || !user.email_verified || user.email.toLowerCase() !== ADMIN_EMAIL)
      return res.status(403).json({ error: 'Not allowed' });

    const { url, format } = req.body || {};
    if (!OK_URL.test(url || '') || !['mp3', 'mp4'].includes(format))
      return res.status(400).json({ error: 'Use a YouTube or Instagram link and pick MP3/MP4' });

    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ap-'));
    const args = [
      '--no-playlist', '--embed-thumbnail', '--embed-metadata',
      '--convert-thumbnails', 'jpg', '-o', path.join(dir, '%(title).120B.%(ext)s'),
    ];
    if (process.env.COOKIES_FILE) args.push('--cookies', process.env.COOKIES_FILE);
    if (format === 'mp3') args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
    else args.push('-f', 'bv*+ba/b', '--merge-output-format', 'mp4');
    args.push('--print', 'after_move:%(title)s|||%(artist,creator,uploader)s|||%(thumbnail)s', url);

    const { stdout } = await run('yt-dlp', args, { timeout: 15 * 60 * 1000, maxBuffer: 1e7 });
    const [title, artist, thumb] = stdout.trim().split('\n').pop().split('|||');
    const file = (await fs.readdir(dir)).find((f) => f.endsWith('.' + format));
    if (!file) throw new Error('No output file');
    const full = path.join(dir, file);

    // Back up to Firebase
    const dest = `library/${Date.now()}-${file}`;
    await bucket.upload(full, { destination: dest });
    await db.collection('songs').add({
      title, artist, thumbnail: thumb, format, filename: file, path: dest,
      source: url, createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    res.setHeader('X-Filename', encodeURIComponent(file));
    res.download(full, file, () => fs.rm(dir, { recursive: true, force: true }));
  } catch (e) {
    console.error(e);
    if (dir) fs.rm(dir, { recursive: true, force: true });
    res.status(500).json({ error: 'Download failed. The link may be private or blocked.' });
  }
});

app.listen(process.env.PORT || 8080);
