'use client'

import React, { useEffect, useState } from 'react'

export default function DebugAuthPage() {
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState<string>('')
  useEffect(() => {
    fetch('/api/debug/auth')
      .then((r) => r.json())
      .then((j) => setData(j?.data || j))
      .catch((e) => setError(String(e)))
  }, [])
  return (
    <div style={{ padding: 16 }}>
      <h2>Auth Debug</h2>
      {error ? <div style={{ color: 'red' }}>Error: {error}</div> : null}
      {!data ? <div>Loading...</div> : (
        <div style={{ display: 'grid', gap: 12 }}>
          <div>
            <strong>user_token_present:</strong> {String(data?.user_token_present)}
          </div>
          <div>
            <strong>authorization_header:</strong> {data?.authorization_header || '(none)'}
          </div>
          <div>
            <strong>jwt_claims:</strong>
            <pre style={{ background: '#111', color: '#0f0', padding: 12, overflowX: 'auto' }}>{JSON.stringify(data?.jwt_claims ?? null, null, 2)}</pre>
          </div>
          <div>
            <strong>cookies:</strong>
            <pre style={{ background: '#111', color: '#0f0', padding: 12, overflowX: 'auto' }}>{JSON.stringify(data?.cookies ?? {}, null, 2)}</pre>
          </div>
          <div>
            <em>用户端 Authorization 仅存在于服务端 → 后端这一步；浏览器 Network 不显示。管理端 Authorization 在浏览器 Network 可见。</em>
          </div>
        </div>
      )}
    </div>
  )
}