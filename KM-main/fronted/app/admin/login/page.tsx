'use client';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useSimpleTranslation } from '@/lib/i18n-simple';

export default function AdminLoginPage() {
  const { t } = useSimpleTranslation();
  const [email, setEmail] = useState('admin@kmarket.local');
  const [password, setPassword] = useState('admin123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        const msg = data?.error?.message || t('admin.login.failed');
        setError(msg);
        return;
      }
      const token = data?.data?.token;
      if (token) {
        localStorage.setItem('admin_token', token);
        document.cookie = `admin_token=${token}; path=/; max-age=1800; samesite=lax`;
      }
      window.location.href = '/admin';
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <form onSubmit={onSubmit} className="w-full max-w-sm bg-card text-card-foreground p-6 rounded-md shadow">
        <h1 className="text-xl font-semibold mb-4">{t('admin.login.title')}</h1>
        {error && <div className="mb-3 text-sm text-destructive">{error}</div>}
        <div className="mb-3 space-y-2">
          <Label htmlFor="email" className="text-sm">{t('admin.login.email')}</Label>
          <Input id="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={t('admin.login.emailPlaceholder')} />
        </div>
        <div className="mb-4 space-y-2">
          <Label htmlFor="password" className="text-sm">{t('admin.login.password')}</Label>
          <Input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t('admin.login.passwordPlaceholder')} />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? t('admin.login.loading') : t('admin.login.submit')}
        </Button>
      </form>
    </div>
  );
}