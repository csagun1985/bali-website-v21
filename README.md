# Bali Website v21

The complete Cloudflare-ready source for **Bali Hub 2026**.

It includes:

- The full responsive Bali trip website
- Installable PWA support for Android, iPhone and iPad
- Offline app shell and automatic service-worker updates
- Trip Updates and the in-app notification centre
- Whole-group chat and individual team chats
- Team Leader Mode
- Shared trip photo uploads, likes and deletion permissions
- 20 MB original photo uploads with browser-side optimisation
- Cloudflare D1 storage for chats, notifications and photo records
- Cloudflare R2 storage for uploaded photos

## Requirements

- Node.js 22 or newer
- A Cloudflare account
- A Cloudflare D1 database
- A Cloudflare R2 bucket

## Cloudflare resources already configured

- D1 binding `DB`: `ba867f0a-e33c-4834-9bf8-43b98febb543`
- R2 binding `BUCKET`: `bali-photo-bucket`

Do not add duplicate `DB` or `BUCKET` bindings in the Cloudflare dashboard.

## 1. Install the project

Run these commands once from the project folder:

```bash
npm ci
npx wrangler login
```

## 2. Add the Team Leader PIN

For local development:

```bash
cp .dev.vars.example .dev.vars
```

For Cloudflare production:

```bash
npx wrangler secret put TEAM_LEADER_PIN
```

Enter `0987` when prompted.

## 3. Apply the database migrations

```bash
npm run db:migrate:remote
```

The app also safely creates missing tables on first use, but applying the
migrations before launch is recommended.

## 4. Test locally

```bash
npm run dev
```

For the full production check:

```bash
npm test
```

## 5. Deploy directly

```bash
npm run build
npm run deploy
```

## Deploy from Git through Cloudflare

1. Upload this entire folder to a GitHub repository.
2. In Cloudflare, create a new **Workers & Pages** project and import the Git
   repository.
3. Use **Node.js 22**.
4. Set the build command to `npm run build`.
5. Set the deploy command to `npm run deploy`.
6. Add the encrypted environment variable `TEAM_LEADER_PIN` with value `0987`.
7. Deploy.

The Worker name is already set to `bali-website-v21`.

The ZIP is intentionally flat: `package.json`, `wrangler.jsonc`, `app`,
`worker` and `public` belong at the root of the GitHub repository. If you put
them inside another folder, set that folder as Cloudflare's root directory.

## Persistent data

Chats, trip updates, notification activity and photo metadata are stored in D1.
Uploaded photo files are stored in R2. Installing or removing the PWA on a phone
does not delete this shared data.

Device-local information is limited to read/unread notification status, the
selected name and permission to delete content posted from that device.

## Important

Do not remove the `DB`, `BUCKET` or `TEAM_LEADER_PIN` bindings. They power the
communication and photo features. 
