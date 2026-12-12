# Aperture setup

1. **Firebase**: create a project → enable Authentication (Google), Firestore, Storage.
   Add a Web app and paste its config into `web/config.js`. Put your email in `config.js`,
   `firestore.rules` and `storage.rules`, then paste the rules into the Firebase console.
   Authentication → Settings → Authorized domains: add your Netlify domain.
2. **Service account**: Project settings → Service accounts → Generate key (JSON).
3. **Server**: push the `server/` folder to GitHub, deploy as a Docker web service (Render/Railway/Fly).
   Env vars: `FIREBASE_SERVICE_ACCOUNT` (the whole JSON), `FIREBASE_STORAGE_BUCKET`,
   `ADMIN_EMAIL`, `SITE_ORIGIN` (your Netlify URL). Put the server URL in `web/config.js`.
4. **Site**: drag the `web/` folder onto Netlify (or connect the repo; `netlify.toml` is included).
Notes: Instagram often needs login cookies (set `COOKIES_FILE`); keep yt-dlp updated by redeploying.
