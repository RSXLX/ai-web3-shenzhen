'use client'

import { useEffect } from 'react'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error(error)
  }, [error])

  return (
    <div className="min-h-[50vh] flex items-center justify-center p-6">
      <div className="max-w-xl w-full text-center space-y-4">
        <h2 className="text-2xl font-semibold">Something went wrong</h2>
        <p className="text-sm opacity-80">
          An unexpected error occurred while rendering this page.
        </p>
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
            Try again
          </button>
        </div>
      </div>
    </div>
  )
}