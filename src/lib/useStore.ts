import { useEffect, useState } from 'react'
import type { Goal, Settings, StudyDoc } from './types'
import { loadDocs, loadGoals, loadSettings, subscribe } from './storage'

export function useGoals() {
  const [goals, setGoals] = useState<Goal[] | null>(null)

  useEffect(() => {
    let cancelled = false
    async function run() {
      const g = await loadGoals()
      if (!cancelled) setGoals(g)
    }
    void run()
    const unsub = subscribe(() => void run())
    return () => {
      cancelled = true
      void unsub()
    }
  }, [])

  return goals
}

export function useDocs() {
  const [docs, setDocs] = useState<StudyDoc[] | null>(null)

  useEffect(() => {
    let cancelled = false
    async function run() {
      const d = await loadDocs()
      if (!cancelled) setDocs(d)
    }
    void run()
    const unsub = subscribe(() => void run())
    return () => {
      cancelled = true
      void unsub()
    }
  }, [])

  return docs
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    let cancelled = false
    async function run() {
      const s = await loadSettings()
      if (!cancelled) setSettings(s)
    }
    void run()
    const unsub = subscribe(() => void run())
    return () => {
      cancelled = true
      void unsub()
    }
  }, [])

  return settings
}

