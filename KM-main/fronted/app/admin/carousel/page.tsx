'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Table } from 'antd';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { CarouselItem, CarouselCreatePayload, CarouselUpdatePayload } from '@/types/carousel';
import { apiClient } from '@/lib/apiClient';
import { useSimpleTranslation } from '@/lib/i18n-simple';

export default function CarouselAdminPage() {
  const { t } = useSimpleTranslation();
  const [items, setItems] = useState<CarouselItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = async () => {
    try {
      setLoading(true);
      setError(null);
      const raw = await apiClient.get('/api/admin/carousel', { timeoutMs: 8000 });
      // 兼容后端 ApiResponse { success, data } 包装
      const payload = raw?.data ?? raw;
      const list: any[] = Array.isArray(payload?.items) ? payload.items : Array.isArray(raw?.items) ? raw.items : [];
      // 后端字段为 image_url，映射为前端的 imageUrl
      const mapped: CarouselItem[] = list.map((it) => ({
        id: String(it.id || ''),
        title: String(it.title || ''),
        subtitle: it.subtitle || undefined,
        imageUrl: String(it.image_url || it.imageUrl || ''),
        href: String(it.href || ''),
        order: Number(it.order || 1),
        enabled: Boolean(it.enabled ?? true),
        createdAt: it.created_at || it.createdAt || undefined,
        updatedAt: it.updated_at || it.updatedAt || undefined,
      }));
      setItems(mapped);
    } catch (e: any) {
      setError(e?.message || 'fetch_failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, []);

  const onCreate = async (payload: CarouselCreatePayload) => {
    // 映射为后端字段 image_url
    const body = {
      id: payload.id,
      title: payload.title,
      subtitle: payload.subtitle,
      image_url: payload.imageUrl,
      href: payload.href,
      order: payload.order,
      enabled: payload.enabled,
    };
    const json = await apiClient.post('/api/admin/carousel', body, { timeoutMs: 8000 });
    // 后端返回 ApiResponse，成功状态为 success
    if (json?.success !== false) fetchItems();
  };

  const onUpdate = async (payload: CarouselUpdatePayload) => {
    // 映射为后端字段 image_url
    const body: any = { id: payload.id };
    if (payload.title != null) body.title = payload.title;
    if (payload.subtitle != null) body.subtitle = payload.subtitle;
    if (payload.imageUrl != null) body.image_url = payload.imageUrl;
    if (payload.href != null) body.href = payload.href;
    if (payload.order != null) body.order = payload.order;
    if (payload.enabled != null) body.enabled = payload.enabled;
    const json = await apiClient.put(`/api/admin/carousel/${payload.id}`, body, { timeoutMs: 8000 });
    if (json?.success !== false) fetchItems();
  };

  const onDelete = async (id: string) => {
    const json = await apiClient.delete(`/api/admin/carousel/${id}`, { timeoutMs: 8000 });
    if (json?.success !== false) fetchItems();
  };

  const [draft, setDraft] = useState<CarouselCreatePayload>({ title: '', subtitle: '', imageUrl: '', href: '', order: 1, enabled: true });
  const [wallpapers, setWallpapers] = useState<string[]>([]);
  useEffect(() => { (async () => { try { const json = await apiClient.get('/api/wallpaper/list'); setWallpapers(json.files || []); } catch {} })(); }, []);

  const [uploading, setUploading] = useState<boolean>(false);
  const onUpload = async (file: File | null) => {
    if (!file) return;
    try {
      setUploading(true);
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/wallpaper/upload', { method: 'POST', body: form });
      const json = await res.json();
      if (json?.ok && json?.url) {
        setDraft(d => ({ ...d, imageUrl: json.url }));
      }
    } catch (e) {
      console.error('upload failed:', e);
    } finally {
      setUploading(false);
    }
  };

  const sorted = useMemo(() => [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [items]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const filtered = useMemo(() => sorted.filter(it => {
    const okQ = q.trim() ? (it.title.toLowerCase().includes(q.toLowerCase()) || it.href.toLowerCase().includes(q.toLowerCase())) : true;
    const okS = status ? ((status === 'enabled' && it.enabled) || (status === 'disabled' && !it.enabled)) : true;
    return okQ && okS;
  }), [sorted, q, status]);
  const pageItems = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);
  const total = filtered.length;

  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editHref, setEditHref] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const validateHref = (href: string) => {
    const v = href.trim();
    if (!v) return t('admin.carousel.edit.hrefEmpty');
    const isAbsolute = /^https?:\/\//i.test(v);
    const isRelative = v.startsWith('/');
    if (!isAbsolute && !isRelative) return t('admin.carousel.edit.hrefInvalid');
    return null;
  };

  return (
    <div className="container mx-auto px-4 py-6">
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>{t('admin.carousel.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm">{t('admin.carousel.create.titleLabel')}</label>
              <Input value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))} placeholder={t('admin.carousel.create.titlePlaceholder')} />
            </div>
            <div>
              <label className="text-sm">{t('admin.carousel.create.subtitleLabel')}</label>
              <Input value={draft.subtitle} onChange={e => setDraft(d => ({ ...d, subtitle: e.target.value }))} placeholder={t('admin.carousel.create.subtitlePlaceholder')} />
            </div>
            <div>
              <label className="text-sm">{t('admin.carousel.create.imageUrl')}</label>
              <Input value={draft.imageUrl} onChange={e => setDraft(d => ({ ...d, imageUrl: e.target.value }))} placeholder="/api/wallpaper/wallhaven-4l33el_1920x1080.png" />
              <div className="mt-2 flex items-center gap-2 overflow-x-auto">
                {wallpapers.map(name => (
                  <button key={name} className="text-xs underline" onClick={() => setDraft(d => ({ ...d, imageUrl: `/api/wallpaper/${name}` }))}>{name}</button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Input type="file" accept="image/*" onChange={e => onUpload((e.target as HTMLInputElement).files?.[0] || null)} />
                {uploading && <span className="text-xs text-muted-foreground">{t('admin.carousel.uploading')}</span>}
            </div>
            </div>
            <div>
              <label className="text-sm">{t('admin.carousel.create.href')}</label>
              <Input value={draft.href} onChange={e => setDraft(d => ({ ...d, href: e.target.value }))} placeholder="/sports-betting?league=NBA" />
            </div>
            <div>
              <label className="text-sm">{t('admin.carousel.create.order')}</label>
              <Input type="number" value={draft.order} onChange={e => setDraft(d => ({ ...d, order: parseInt(e.target.value || '1', 10) }))} />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="enabled" checked={draft.enabled} onCheckedChange={(v) => setDraft(d => ({ ...d, enabled: !!v }))} />
              <Label htmlFor="enabled" className="text-sm">{t('admin.carousel.create.enabled')}</Label>
            </div>
          </div>
          <div className="mt-4">
            <Button onClick={() => onCreate(draft)}>{t('admin.carousel.create.add')}</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('admin.carousel.list.title', { count: total as any })}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-2 items-end">
            <Input placeholder={t('admin.carousel.list.searchPlaceholder')} value={q} onChange={e => { setQ(e.target.value); setPage(1); }} className="w-64" />
            <select className="border rounded h-10 px-2 bg-transparent" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
              <option value="">{t('admin.carousel.filters.allStatus')}</option>
              <option value="enabled">{t('admin.carousel.filters.enabled')}</option>
              <option value="disabled">{t('admin.carousel.filters.disabled')}</option>
            </select>
            <Button variant="secondary" onClick={() => { setQ(''); setStatus(''); setPage(1); }}>{t('admin.carousel.filters.clear')}</Button>
          </div>
          <Table
            rowKey="id"
            loading={loading}
            dataSource={pageItems}
            size="small"
            pagination={{ current: page, pageSize, total, onChange: (p, ps) => { setPage(p); setPageSize(ps); } }}
            columns={[
              { title: t('admin.carousel.table.title'), dataIndex: 'title', ellipsis: true },
              { title: t('admin.carousel.table.subtitle'), dataIndex: 'subtitle', ellipsis: true },
              { title: t('admin.carousel.table.image'), key: 'image', render: (_: any, it: CarouselItem) => (<img src={it.imageUrl} alt={it.title} className="h-10 w-18 object-cover rounded" />) },
              { title: t('admin.carousel.table.href'), dataIndex: 'href' },
              { title: t('admin.carousel.table.order'), dataIndex: 'order', width: 80 },
              { title: t('admin.carousel.table.status'), key: 'enabled', width: 80, render: (_: any, it: CarouselItem) => (it.enabled ? t('admin.carousel.enabled') : t('admin.carousel.disabled')) },
              { title: t('admin.carousel.table.actions'), key: 'actions', width: 240, render: (_: any, it: CarouselItem) => (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => onUpdate({ id: it.id, enabled: !it.enabled })}>{it.enabled ? t('admin.carousel.actions.disable') : t('admin.carousel.actions.enable')}</Button>
                  <Button variant="outline" size="sm" onClick={() => onUpdate({ id: it.id, order: 1 })}>{t('admin.carousel.actions.pinTop')}</Button>
                  <Button variant="outline" size="sm" onClick={() => onUpdate({ id: it.id, order: it.order + 1 })}>{t('admin.carousel.actions.moveBack')}</Button>
                  <Button variant="outline" size="sm" onClick={() => { setEditOpen(true); setEditId(it.id); setEditHref(it.href); setEditError(null); }}>{t('admin.carousel.actions.editHref')}</Button>
                  <Button variant="destructive" size="sm" onClick={() => onDelete(it.id)}>{t('admin.carousel.actions.delete')}</Button>
                </div>
              ) },
            ]}
          />
          {error && <div className="mt-2 text-xs text-red-500">{t('admin.carousel.fetch_failed')}: {error}</div>}
          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('admin.carousel.edit.title')}</DialogTitle>
                <DialogDescription>{t('admin.carousel.edit.desc')}</DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label className="text-sm">{t('admin.carousel.edit.href')}</Label>
                <Input
                  value={editHref}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEditHref(v);
                    setEditError(validateHref(v));
                  }}
                  placeholder={t('admin.carousel.edit.hrefPlaceholder')}
                />
                <div className="text-xs text-muted-foreground">{t('admin.carousel.edit.hint')}</div>
                {editError && (
                  <Alert variant="destructive">
                    <AlertDescription>{editError}</AlertDescription>
                  </Alert>
                )}
                {editHref && (
                  <div className="text-xs">
                    {t('admin.carousel.edit.preview')}: <a className="underline" href={editHref} target="_blank" rel="noreferrer">{editHref}</a>
                  </div>
                )}
              </div>
              <DialogFooter>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={() => { setEditOpen(false); setEditId(null); setEditHref(''); setEditError(null); }}>{t('common.cancel')}</Button>
                  <Button
                    onClick={async () => {
                      const err = validateHref(editHref);
                      setEditError(err);
                      if (err || !editId) return;
                      await onUpdate({ id: editId, href: editHref.trim() });
                      setEditOpen(false);
                      setEditId(null);
                      setEditHref('');
                      setEditError(null);
                    }}
                    disabled={!!editError || !editId}
                  >{t('common.save')}</Button>
                </div>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    </div>
  );
}