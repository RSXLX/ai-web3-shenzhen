'use client'
import React from 'react'

export default function XLogo({ className, width = 20, height = 20 }: { className?: string; width?: number; height?: number }) {
  return (
    <svg className={className} width={width} height={height} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4 L20 20" />
      <path d="M20 4 L4 20" />
    </svg>
  )
}