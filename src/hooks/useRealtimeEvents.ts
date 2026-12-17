'use client'

import { useEffect, useRef } from 'react'
import { API_BASE_URL } from '@/lib/api-client'

export interface RealtimeEventPayload {
  type: string
  table?: string
  op?: string
  id?: string
  shop_id?: string
  slug?: string
  date?: string
}

interface UseRealtimeEventsOptions {
  topics: string[]
  slug?: string
  enabled?: boolean
  onEvent: (event: RealtimeEventPayload) => void
}

export function useRealtimeEvents({
  topics,
  slug,
  enabled = true,
  onEvent,
}: UseRealtimeEventsOptions) {
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  const topicsKey = topics.filter(Boolean).join(',')

  useEffect(() => {
    if (!enabled || !topicsKey) return

    let es: EventSource | null = null
    let closed = false
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let retryDelay = 1000

    function connect() {
      if (closed) return
      const params = new URLSearchParams({ topics: topicsKey })
      if (slug) params.set('slug', slug)
      const url = `${API_BASE_URL}/api/v1/events?${params.toString()}`

      es = new EventSource(url, { withCredentials: true })

      es.addEventListener('connected', () => {
        retryDelay = 1000
      })

      es.addEventListener('update', (e: MessageEvent) => {
        try {
          const parsed = JSON.parse(e.data) as RealtimeEventPayload
          onEventRef.current(parsed)
        } catch {
          // Ignore malformed event
        }
      })

      es.onerror = () => {
        es?.close()
        es = null
        if (!closed) {
          retryTimer = setTimeout(() => {
            retryDelay = Math.min(retryDelay * 2, 15000)
            connect()
          }, retryDelay)
        }
      }
    }

    connect()

    return () => {
      closed = true
      if (retryTimer) clearTimeout(retryTimer)
      es?.close()
    }
  }, [topicsKey, slug, enabled])
}
