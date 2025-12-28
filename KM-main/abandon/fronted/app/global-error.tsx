'use client'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <body>
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-xl w-full text-center space-y-4">
            <h2 className="text-2xl font-semibold">Something went wrong</h2>
            {error?.message ? (
              <pre className="text-left text-xs bg-black/5 dark:bg-white/5 p-3 rounded overflow-auto">
                {error.message}
              </pre>
            ) : null}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => reset()}
                className="inline-flex items-center rounded px-3 py-2 bg-blue-600 text-white hover:bg-blue-500"
              >
                Reload app
              </button>
            </div>
          </div>
        </div>
      </body>
    </html>
  )
}