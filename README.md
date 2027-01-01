# 🪡 Stitch AI Builder

> AI-powered app prototyping and UI generation — like Google Stitch.
> Powered by **Groq AI** (free, no credit card needed).

![Next.js](https://img.shields.io/badge/Next.js-14-black?style=flat&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat&logo=typescript)
![Groq](https://img.shields.io/badge/Groq-Free_AI-orange?style=flat)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38bdf8?style=flat&logo=tailwindcss)

---

## 🚀 Quick Start (5 minutes)

### Step 1 — Get a FREE Groq API Key

1. Go to **https://console.groq.com**
2. Sign up (no credit card, completely free)
3. Click **"API Keys"** → **"Create API Key"**
4. Copy the key — it starts with `gsk_...`

### Step 2 — Install & configure

```bash
# Extract and enter the project
cd stitch-app

# Install dependencies
npm install

# Create environment file
cp .env.example .env.local
```

Open `.env.local` and replace the placeholder:
```env
GROQ_API_KEY=gsk_your_actual_key_here
```

### Step 3 — Run

```bash
npm run dev
```

Open **http://localhost:3000** 🎉

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🤖 AI Generation | Describe your app → get 5-7 realistic screens instantly |
| 🎨 Infinite Canvas | Zoom, pan, drag screens, draw connections |
| 📱 Prototype Mode | Figma-style click-through preview |
| 💬 AI Chat | Ask questions, modify screens via conversation |
| 💻 Code Export | Download production-ready ZIP in any framework |
| 🗂️ Templates | SaaS, E-Commerce, AI/ML platform starters |
| ↩️ Undo/Redo | 50-step history |
| 🖼️ Screen Editor | AI-powered per-screen modifications |
| 📊 Inspector | Screen metadata, connections, tech details |

---

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+A` | Select all |
| `Ctrl+S` | Save project |
| `V` | Select tool |
| `H` | Pan tool |
| `Delete` | Delete selected |
| `Ctrl+=` | Zoom in |
| `Ctrl+-` | Zoom out |
| `?` | Show all shortcuts |

---

## 📁 Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── generate/route.ts    ← AI screen generation (Groq)
│   │   ├── chat/route.ts        ← AI chat assistant (Groq)
│   │   ├── edit-screen/route.ts ← AI screen editing (Groq)
│   │   └── export/route.ts      ← Code export (Groq)
│   ├── layout.tsx
│   ├── page.tsx
│   └── globals.css
├── components/
│   ├── StitchApp.tsx            ← Main app shell
│   ├── canvas/                  ← Canvas, ScreenCard, Toolbar, etc.
│   ├── panels/                  ← Chat, Code, Inspector panels
│   ├── modals/                  ← Prototype, Export, Editor modals
│   └── ui/                      ← Keyboard shortcuts
├── store/useStore.ts            ← Zustand global state
├── hooks/
│   ├── useGenerate.ts           ← AI generation hook
│   └── useExport.ts             ← Export hook
└── lib/
    ├── groq.ts                  ← Shared Groq client & utilities
    └── templates.ts             ← Built-in app templates
```

---

## 🆓 Groq Free Tier Limits

| Model | Requests/min | Tokens/min | Daily limit |
|-------|-------------|------------|-------------|
| llama-3.3-70b-versatile | 30 | 6,000 | 1,000 req |
| llama-3.1-8b-instant | 30 | 20,000 | 14,400 req |

More than enough for building and testing your apps.

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 App Router |
| Language | TypeScript 5 |
| AI Provider | Groq (free) — Llama 3.3 70B |
| Styling | Tailwind CSS 3 |
| State | Zustand |
| Icons | Lucide React |
| Code Editor | Monaco Editor |
| Export | JSZip + FileSaver |
| Toasts | React Hot Toast |

---

## 🚢 Deploy to Vercel (free)

```bash
npm i -g vercel
vercel --prod
```

Add `GROQ_API_KEY` to your Vercel environment variables.

---

*Built with ❤️ — powered by [Groq](https://groq.com) (free AI)*

---

## 🎨 Figma Integration

Import your real Figma designs directly into the canvas.

### How to use

1. Click **"Figma"** button in the top bar (or the "Import Figma" chip in the prompt bar)
2. Paste your **Figma file URL** — e.g. `https://www.figma.com/file/ABC123/My-App`
3. Enter your **Figma Personal Access Token** (free, see steps below)
4. Select which frames/screens to import
5. Click **"Add to Canvas"**

### Getting a Figma Personal Access Token (free)

1. Go to **figma.com** → click your avatar → **Settings**
2. Scroll to **"Personal access tokens"**
3. Click **"Generate new token"** → give it a name
4. Copy the token — it starts with `figd_...`

> Works with all Figma plans: Starter (free), Professional, and Organization.

### What gets imported

- ✅ Real screen screenshots (PNG exports from Figma)
- ✅ Frame names used as screen names
- ✅ Auto-arranged on canvas
- ✅ Sequential connections between screens
- ✅ Up to 20 frames per import
- ✅ Select/deselect individual frames before importing
