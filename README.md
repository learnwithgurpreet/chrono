# ChronoLog — Next.js Watch Collection & Wrist Tracker

A watch collection and daily wrist-time tracker built with **Next.js (App Router)** and **MongoDB Atlas**.

- **Watch catalog**: Stored as a static JSON file at [`src/data/watches.json`](src/data/watches.json) (not in the database).
- **Accounts & wearing logs**: Stored in **MongoDB** (`users` and `history` collections). Users must create an account or sign in before logging watch entries.

## Features

- **My Collection** loaded directly from `src/data/watches.json`.
- **Brand Filters & Search** with minimal watch cards.
- **Account Authentication** (Create Account / Sign In) with `scrypt` password hashing and signed `HttpOnly` session cookies.
- **Wear Today & Wearing History** synced to MongoDB, with backdating support, delete controls, and a rotation breakdown chart.
- **JSON Backup & Restore**: Export your wearing history as a `.json` file and import it anytime (Merge or Replace mode).

## Deploy on Vercel with MongoDB Atlas (Free Tier)

1. Push this repository to GitHub/GitLab/Bitbucket and import it into **Vercel** (Next.js is detected automatically).
2. Go to **Storage → Create Database → MongoDB Atlas** and choose the **M0 Free** cluster (**\$0/month**, 512 MB storage). Vercel automatically links `MONGODB_URI`.
3. Add **`SESSION_SECRET`** in **Project Settings → Environment Variables** (generate one with `openssl rand -hex 32`).
4. Optionally set **`MONGODB_DB`** (defaults to `chronolog`).
5. Redeploy.

## Local Development

```bash
cp .env.example .env.local
# Fill in MONGODB_URI and SESSION_SECRET in .env.local
pnpm install
pnpm dev
```

## Updating Your Watch List

Edit [`src/data/watches.json`](src/data/watches.json) and redeploy. Keep each watch's `"id"` stable once you start logging wearing history against it.
