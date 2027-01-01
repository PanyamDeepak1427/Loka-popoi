#!/bin/bash
# Stitch AI Builder — Quick Setup

set -e
echo ""
echo "🪡  Stitch AI Builder Setup"
echo "==============================="

# Check Node
if ! command -v node &>/dev/null; then
  echo "❌ Node.js not found. Install from https://nodejs.org (v18+)"
  exit 1
fi
echo "✅ Node.js $(node -v)"

# Install deps
echo ""
echo "📦 Installing dependencies..."
npm install

# Create .env.local
if [ ! -f ".env.local" ]; then
  cp .env.example .env.local
  echo ""
  echo "┌──────────────────────────────────────────────────┐"
  echo "│  ⚡ ONE STEP LEFT — Add your FREE Groq API key   │"
  echo "│                                                  │"
  echo "│  1. Go to  https://console.groq.com              │"
  echo "│  2. Sign up FREE (no credit card)                │"
  echo "│  3. API Keys → Create Key → copy it              │"
  echo "│  4. Open .env.local and paste:                   │"
  echo "│     GROQ_API_KEY=gsk_your_key_here               │"
  echo "│  5. Run:  npm run dev                            │"
  echo "└──────────────────────────────────────────────────┘"
else
  echo "✅ .env.local already exists"
  echo ""
  echo "▶  Start with:  npm run dev"
  echo "   Then open:   http://localhost:3000"
fi
echo ""
