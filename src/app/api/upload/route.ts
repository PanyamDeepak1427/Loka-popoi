import { NextRequest, NextResponse } from 'next/server';
import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'node:path';
import { appDataPath } from '@/lib/appDataPath';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml',
  'application/pdf', 'text/plain', 'text/markdown',
]);

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: 'File is too large. Maximum size is 10 MB.' }, { status: 413 });
    if (file.type && !ALLOWED_TYPES.has(file.type)) return NextResponse.json({ error: 'Unsupported file type.' }, { status: 415 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const baseName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_').slice(-120);
    const filename = `${Date.now()}-${baseName || 'upload'}`;
    const uploadDir = appDataPath('uploads');
    await mkdir(uploadDir, { recursive: true });
    await writeFile(path.join(uploadDir, filename), buffer, { flag: 'wx' });

    return NextResponse.json({ url: `/api/upload?file=${encodeURIComponent(filename)}` });
  } catch (err) {
    console.error('Upload Error:', err);
    return NextResponse.json({ error: 'File upload failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const filename = req.nextUrl.searchParams.get('file') || '';
  if (
    path.basename(filename) !== filename ||
    !/^\d+-[a-zA-Z0-9._-]{1,120}$/.test(filename)
  ) {
    return NextResponse.json({ error: 'Invalid upload name' }, { status: 400 });
  }

  try {
    const content = await readFile(appDataPath(path.join('uploads', filename)));
    const extension = path.extname(filename).toLowerCase();
    const contentType = {
      '.gif': 'image/gif',
      '.jpeg': 'image/jpeg',
      '.jpg': 'image/jpeg',
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
      '.txt': 'text/plain; charset=utf-8',
      '.webp': 'image/webp',
      '.md': 'text/markdown; charset=utf-8',
    }[extension] || 'application/octet-stream';
    return new NextResponse(content, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Upload not found' }, { status: 404 });
  }
}
