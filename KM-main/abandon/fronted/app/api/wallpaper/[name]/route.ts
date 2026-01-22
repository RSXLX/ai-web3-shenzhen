import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

export async function GET(_: Request, { params }: { params: { name: string } }) {
  const file = params.name;
  const base = path.join(process.cwd(), 'lib', 'wallpapaer');
  const target = path.join(base, file);
  try {
    const buf = await fs.readFile(target);
    const ext = path.extname(file).toLowerCase();
    const type = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'application/octet-stream';
    return new Response(buf.buffer as ArrayBuffer, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600' } });
  } catch (e: any) {
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8080';
      const origin = baseUrl.replace(/\/api\/v1\/?$/, '');
      const url = `${origin}/api/wallpaper/${encodeURIComponent(file)}`;
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) {
        return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 });
      }
      const ct = resp.headers.get('Content-Type') || 'application/octet-stream';
      const cc = resp.headers.get('Cache-Control') || 'public, max-age=3600';
      const ab = await resp.arrayBuffer();
      return new Response(ab, { headers: { 'Content-Type': ct, 'Cache-Control': cc } });
    } catch {
      return NextResponse.json({ ok: false, error: 'not_found' }, { status: 404 });
    }
  }
}