import type { Screen } from '@/types';

export interface ProjectFile {
  name: string;
  path: string;
  content: string;
}

export function generateProjectFiles(
  projectName: string,
  screens: Screen[],
  techStack: string
): ProjectFile[] {
  const safeProjectName = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const files: ProjectFile[] = [];

  // Extract <style> blocks and inline CSS into each screen folder's styles.css
  const extractScreenStyles = (sc: Screen, slug: string): { cleanHtml: string; cssContent: string } => {
    const raw = sc.html || '';
    const styleBlocks: string[] = [];
    let cleanHtml = raw.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_m, css: string) => {
      if (css.trim()) styleBlocks.push(css.trim());
      return '';
    });

    const cssHeader = `/* Styles for ${sc.name} (${slug}) */\n.screen-${slug} {\n  width: 100%;\n  min-height: 100vh;\n  box-sizing: border-box;\n}\n`;
    const cssContent =
      styleBlocks.length > 0
        ? `${cssHeader}\n${styleBlocks.join('\n\n')}\n`
        : `${cssHeader}\n.screen-${slug} > * {\n  width: 100%;\n}\n`;

    return { cleanHtml: cleanHtml.trim(), cssContent };
  };

  // Helper to convert Screen HTML to component JSX importing its local ./styles.css
  const toReactComponent = (sc: Screen, slug: string, cleanHtml: string) => {
    const componentName = sc.name.replace(/[^a-zA-Z0-9]/g, '') || 'Screen';
    return `'use client';
import React from 'react';
import './styles.css';

/**
 * Screen: ${sc.name}
 * Generated via POPOI using ${techStack}
 */
export default function ${componentName}Screen() {
  return (
    <div className="screen-${slug} w-full h-full min-h-screen bg-[#0f0f0f] text-white overflow-y-auto">
      <div
        className="popoi-screen-container"
        dangerouslySetInnerHTML={{
          __html: \`${cleanHtml.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`
        }}
      />
    </div>
  );
}
`;
  };

  // 1. ROOT files
  files.push({
    name: 'README.md',
    path: 'README.md',
    content: `# ${projectName}

This project was built and designed using Stitch AI Builder.

## Tech Stack
- **Frontend**: Next.js 14, React, Tailwind CSS, Zustand
- **Backend**: Node.js, Express, TypeScript, Prisma ORM
- **Database**: PostgreSQL / MongoDB
- **Deployment**: Docker, Vercel / Railway

## Getting Started

### Prerequisites
- Node.js (v18+)
- Docker (optional)

### Installation
1. Clone the repository
2. Install root dependencies:
   \`\`\`bash
   npm install
   \`\`\`
3. Set up your environment variables:
   \`\`\`bash
   cp .env.example .env
   \`\`\`

### Running the Application
To run both frontend and backend in development mode concurrently:
\`\`\`bash
npm run dev
\`\`\`
`
  });

  files.push({
    name: '.env.example',
    path: '.env.example',
    content: `# App configuration
PORT=5000
NODE_ENV=development
API_URL=http://localhost:5000/api

# Database connection
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/${safeProjectName}?schema=public"

# Authentication secret
JWT_SECRET="super-secret-key-change-in-production"
`
  });

  files.push({
    name: 'package.json',
    path: 'package.json',
    content: `{
  "name": "${safeProjectName}-workspace",
  "version": "1.0.0",
  "private": true,
  "workspaces": [
    "frontend",
    "backend"
  ],
  "scripts": {
    "dev": "concurrently \\"npm run dev --workspace=frontend\\" \\"npm run dev --workspace=backend\\"",
    "build": "npm run build --workspaces",
    "start": "npm run start --workspaces"
  },
  "devDependencies": {
    "concurrently": "^8.2.0"
  }
}`
  });

  // 2. SHARED files
  files.push({
    name: 'types.ts',
    path: 'shared/types.ts',
    content: `export interface User {
  id: string;
  email: string;
  name?: string;
  createdAt: string;
}

export interface AppConfig {
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
}

export interface ScreenData {
  id: string;
  name: string;
  path: string;
}
`
  });

  // 3. ARCHITECTURE files
  files.push({
    name: 'system-design.md',
    path: 'architecture/system-design.md',
    content: `# System Architecture & Flow

This application is built with a decoupled client-server architecture model.

\`\`\`mermaid
graph TD
    Client[Next.js Client App] <--> |HTTPS / REST| API[Express API Server]
    API <--> |Prisma client| DB[(PostgreSQL Database)]
    Client <--> |Store state| Zustand[Zustand State Store]
    API --> |Auth Validation| JWT[JWT Validator]
\`\`\`

## Core Services
1. **Frontend Client**: Client-side rendering, routing, page view templates, interactive canvas elements.
2. **Backend API**: User verification, business log controllers, database adapter mappings.
3. **Database Layer**: Persistent models.
`
  });

  // 4. DEPLOYMENT files
  files.push({
    name: 'Dockerfile',
    path: 'deployment/Dockerfile',
    content: `FROM node:18-alpine AS base

# Install dependencies only when needed
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/

RUN npm install --workspace=frontend --workspace=backend

COPY . .

# Build assets
RUN npm run build

EXPOSE 3000 5000
CMD ["npm", "run", "dev"]
`
  });

  files.push({
    name: 'docker-compose.yml',
    path: 'deployment/docker-compose.yml',
    content: `version: '3.8'

services:
  app:
    build:
      context: ..
      dockerfile: deployment/Dockerfile
    ports:
      - "3000:3000"
      - "5000:5000"
    environment:
      - NODE_ENV=development
      - JWT_SECRET=compose-dev-secret
    depends_on:
      - db

  db:
    image: postgres:15-alpine
    restart: always
    environment:
      POSTGRES_DB: ${safeProjectName}
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
`
  });

  files.push({
    name: 'vercel.json',
    path: 'deployment/vercel.json',
    content: `{
  "version": 2,
  "builds": [
    {
      "src": "frontend/package.json",
      "use": "@vercel/next"
    }
  ]
}`
  });

  // 5. BACKEND files
  files.push({
    name: 'package.json',
    path: 'backend/package.json',
    content: `{
  "name": "backend",
  "version": "1.0.0",
  "main": "dist/server.js",
  "scripts": {
    "build": "tsc",
    "start": "node dist/server.js",
    "dev": "nodemon src/server.ts"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1",
    "jsonwebtoken": "^9.0.1",
    "@prisma/client": "^5.0.0"
  },
  "devDependencies": {
    "@types/express": "^4.17.17",
    "@types/node": "^20.4.2",
    "nodemon": "^3.0.1",
    "typescript": "^5.1.6"
  }
}`
  });

  files.push({
    name: 'server.ts',
    path: 'backend/src/server.ts',
    content: `import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import apiRoutes from './routes/api';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// API Entry Routes
app.use('/api', apiRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.listen(PORT, () => {
  console.log(\`Server is running on http://localhost:\${PORT}\`);
});
`
  });

  files.push({
    name: 'api.ts',
    path: 'backend/src/routes/api.ts',
    content: `import { Router } from 'express';
import { login, register, getProfile } from '../controllers/authController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Auth routes
router.post('/auth/login', login);
router.post('/auth/register', register);
router.get('/auth/profile', authenticateToken, getProfile);

// App routes
router.get('/config', (req, res) => {
  res.json({
    projectName: "${projectName}",
    features: ${JSON.stringify(screens.map(s => s.name))},
    theme: 'dark'
  });
});

export default router;
`
  });

  files.push({
    name: 'authController.ts',
    path: 'backend/src/controllers/authController.ts',
    content: `import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret';

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  // Simulated authentication logic
  const token = jwt.sign({ email, id: 'user_123' }, JWT_SECRET, { expiresIn: '24h' });

  return res.json({
    token,
    user: { id: 'user_123', email, name: 'Alex' }
  });
}

export async function register(req: Request, res: Response) {
  const { email, password, name } = req.body;
  return res.json({
    success: true,
    user: { id: 'user_123', email, name }
  });
}

export async function getProfile(req: any, res: Response) {
  return res.json({
    user: req.user
  });
}
`
  });

  files.push({
    name: 'auth.ts',
    path: 'backend/src/middleware/auth.ts',
    content: `import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret';

export function authenticateToken(req: any, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}
`
  });

  files.push({
    name: 'schema.prisma',
    path: 'backend/prisma/schema.prisma',
    content: `datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model User {
  id        String   @id @default(uuid())
  email     String   @unique
  password  String
  name      String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  sessions  Session[]
}

model Session {
  id        String   @id @default(uuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  token     String
  expiresAt DateTime
}
`
  });

  // 6. FRONTEND files
  files.push({
    name: 'package.json',
    path: 'frontend/package.json',
    content: `{
  "name": "frontend",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "next": "14.0.0",
    "lucide-react": "^0.292.0",
    "zustand": "^4.4.1"
  },
  "devDependencies": {
    "typescript": "^5.1.6",
    "@types/react": "^18.2.14",
    "tailwindcss": "^3.3.0"
  }
}`
  });

  files.push({
    name: 'layout.tsx',
    path: 'frontend/src/app/layout.tsx',
    content: `import React from 'react';
import './globals.css';

export const metadata = {
  title: '${projectName}',
  description: 'Generated by Stitch AI Builder',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#0f0f0f] text-white font-sans">{children}</body>
    </html>
  );
}
`
  });

  files.push({
    name: 'globals.css',
    path: 'frontend/src/app/globals.css',
    content: `@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --popoi-bg: #09090b;
  --popoi-surface: #111116;
  --popoi-surface-elevated: #181820;
  --popoi-border: #27272f;
  --popoi-primary: #7c3aed;
  --popoi-text: #f8fafc;
  --popoi-muted: #94a3b8;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  background-color: var(--popoi-bg);
  color: var(--popoi-text);
  font-family: Inter, system-ui, -apple-system, sans-serif;
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}
`
  });

  files.push({
    name: 'useStore.ts',
    path: 'frontend/src/store/useStore.ts',
    content: `import { create } from 'zustand';

interface UIStore {
  activeScreenId: string;
  setActiveScreenId: (id: string) => void;
}

export const useStore = create<UIStore>((set) => ({
  activeScreenId: '',
  setActiveScreenId: (id) => set({ activeScreenId: id }),
}));
`
  });

  files.push({
    name: 'api.ts',
    path: 'frontend/src/services/api.ts',
    content: `const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export async function fetchAppConfig() {
  const res = await fetch(\`\${API_BASE}/config\`);
  if (!res.ok) throw new Error('Failed to fetch app configuration');
  return res.json();
}
`
  });

  // Pages / Screens inside Frontend
  if (screens.length === 0) {
    files.push({
      name: 'page.tsx',
      path: 'frontend/src/app/page.tsx',
      content: `'use client';
import React from 'react';

export default function HomePage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0f0f0f] text-white">
      <h1 className="text-2xl font-bold mb-2">Welcome to ${projectName}</h1>
      <p className="text-[#888] text-sm">Please generate screens to populate the source code.</p>
    </div>
  );
}
`
    });
  } else {
    // Generate page.tsx that routes screens
    files.push({
      name: 'page.tsx',
      path: 'frontend/src/app/page.tsx',
      content: `'use client';
import React, { useState } from 'react';
${screens
  .map(
    (s) =>
      `import ${s.name.replace(/[^a-zA-Z0-9]/g, '') || 'Screen'}Screen from './${
        s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'screen'
      }/page';`
  )
  .join('\n')}

export default function HomePage() {
  const [activeScreenIndex, setActiveScreenIndex] = useState(0);

  const screens = [
    ${screens.map((s) => `{ name: "${s.name}", component: <${s.name.replace(/[^a-zA-Z0-9]/g, '')}Screen /> }`).join(',\n    ')}
  ];

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#0f0f0f]">
      {/* Top Navigator */}
      <header className="h-12 border-b border-[#222] bg-[#141414] flex items-center px-4 justify-between">
        <span className="text-sm font-semibold text-white">${projectName}</span>
        <div className="flex items-center gap-2">
          {screens.map((sc, index) => (
            <button
              key={sc.name}
              onClick={() => setActiveScreenIndex(index)}
              className={\`px-3 py-1 text-xs rounded transition-colors \${
                activeScreenIndex === index 
                  ? 'bg-violet-500 text-white' 
                  : 'bg-[#1e1e1e] text-[#aaa] hover:bg-[#2a2a2a]'
              }\`}
            >
              {sc.name}
            </button>
          ))}
        </div>
        <span className="text-[10px] text-[#555] font-mono">Stitch Runtime</span>
      </header>

      {/* Screen Render Area */}
      <div className="flex-1 overflow-hidden relative">
        {screens[activeScreenIndex].component}
      </div>
    </div>
  );
}
`
    });

    // Populate each screen as its own folder with page.tsx and separated styles.css
    screens.forEach((s) => {
      const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'screen';
      const { cleanHtml, cssContent } = extractScreenStyles(s, slug);
      files.push({
        name: 'styles.css',
        path: `frontend/src/app/${slug}/styles.css`,
        content: cssContent,
      });
      files.push({
        name: 'page.tsx',
        path: `frontend/src/app/${slug}/page.tsx`,
        content: toReactComponent(s, slug, cleanHtml),
      });
    });
  }

  // Scaffold Python backend files when Python / FastAPI / Flask / Django is selected
  if (/\b(python|fastapi|flask|django)\b/i.test(techStack)) {
    const isFlask = /flask/i.test(techStack);
    const routeEntries = (screens.length > 0 ? screens : [{ id: 's1', name: 'Home', description: 'Main screen' }])
      .map((sc) => {
        const slug = sc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'home';
        const fnName = slug.replace(/[^a-z0-9]/g, '_') || 'home';
        return { slug, fnName, name: sc.name, description: sc.description || '' };
      });

    files.push({
      name: 'requirements.txt',
      path: 'backend/requirements.txt',
      content: isFlask
        ? `flask>=3.0.0\nflask-cors>=4.0.0\npython-dotenv>=1.0.1\n`
        : `fastapi>=0.115.0\nuvicorn[standard]>=0.30.0\npydantic>=2.7.0\npython-dotenv>=1.0.1\n`,
    });

    files.push({
      name: 'main.py',
      path: 'backend/main.py',
      content: isFlask
        ? `from flask import Flask, jsonify
from flask_cors import CORS
from routers.screens import screens_bp

app = Flask(__name__)
CORS(app)
app.register_blueprint(screens_bp, url_prefix="/api")

@app.get("/health")
def health():
    return jsonify({"status": "ok", "project": "${projectName}", "framework": "Flask"})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=True)
`
        : `from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers.screens import router as screens_router

app = FastAPI(title="${projectName} API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(screens_router, prefix="/api", tags=["screens"])

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "project": "${projectName}", "framework": "FastAPI"}
`,
    });

    const routeHandlers = routeEntries
      .map((r) =>
        isFlask
          ? `@screens_bp.get("/${r.slug}")
def get_${r.fnName}():
    return jsonify({"screen": "${r.name}", "route": "/${r.slug}", "status": "ready"})`
          : `@router.get("/${r.slug}")
def get_${r.fnName}() -> dict[str, str]:
    return {"screen": "${r.name}", "route": "/${r.slug}", "status": "ready"}`
      )
      .join('\n\n');

    files.push({
      name: 'screens.py',
      path: 'backend/routers/screens.py',
      content: isFlask
        ? `from flask import Blueprint, jsonify

screens_bp = Blueprint("screens", __name__)

${routeHandlers}
`
        : `from fastapi import APIRouter

router = APIRouter()

${routeHandlers}
`,
    });
  }

  return files;
}
