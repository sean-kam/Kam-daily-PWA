# KAM Daily PWA

A free MVP Progressive Web App for filtered daily article topics.

It gives each article:

- Category / topic
- Full article link
- KAM Trust Score
- Copyable AI macro
- Search topic button
- USD/KRW exchange-rate card

No paid AI API is required.

## Project structure

```text
kam-daily-pwa/
├─ index.html
├─ styles.css
├─ app.js
├─ config.js
├─ manifest.json
├─ sw.js
├─ assets/
│  ├─ icon.svg
│  ├─ icon-192.png
│  └─ icon-512.png
└─ functions/
   └─ api/
      └─ briefing.js
```

## What works immediately

Open `index.html` locally and the UI works in demo mode.

You can:

- Set daily time
- Set timezone
- Select interests
- Copy AI macros
- Test local notification permission
- Install as a PWA after hosting

## What needs hosting

Live RSS fetching requires the Cloudflare Pages Function at:

```text
/api/briefing
```

Browsers usually block direct RSS fetches because of CORS, so the included Cloudflare function fetches RSS server-side for free.

## Free deployment with Cloudflare Pages

1. Create a GitHub repository.
2. Upload this whole folder.
3. Go to Cloudflare Pages.
4. Connect the repository.
5. Use these settings:

```text
Build command: none
Build output directory: .
```

6. Deploy.
7. Open the Pages URL.
8. On Android/Chrome, choose **Add to Home Screen** or **Install app**.

## Important notification note

This MVP has local notification reminders while the app/PWA is open or recently active.

True background daily push notifications when the app is fully closed require a backend push system using Web Push/VAPID. That is possible on Cloudflare, but it is intentionally not included in this first MVP to keep the project simple and free.

## KAM Trust Score

```text
T = 0.5S + 0.3(b/a × 10) + 0.2(a/c × 10)
```

Where:

```text
S = source trust score
a = article count on similar topics
b = article count on the same exact topic/story
c = article count in the whole field
```

Top academic/technical sources:

```text
Nature = 11
Science = 11
IEEE = 11
```

## Editing categories

Edit `config.js` for frontend labels and keywords.

Edit `functions/api/briefing.js` for backend RSS feeds, source trust scores, and filtering logic.

## MVP limitations

- RSS feeds can change or fail.
- Google/Apple app-store packaging is not included.
- No paid AI summary API is used.
- Full closed-app push notification scheduling is not included yet.
