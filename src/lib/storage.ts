import { get, set } from 'idb-keyval'
import type { Goal, Settings, StudyDoc } from './types'

const KEY_GOALS = 'ss:goals:v1'
const KEY_DOCS = 'ss:docs:v1'
const KEY_SETTINGS = 'ss:settings:v1'

type Listener = () => void
const listeners = new Set<Listener>()

function emit() {
  for (const l of listeners) l()
}

export function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function loadGoals(): Promise<Goal[]> {
  return (await get<Goal[]>(KEY_GOALS)) ?? []
}

export async function saveGoals(goals: Goal[]): Promise<void> {
  await set(KEY_GOALS, goals)
  emit()
}

export async function loadDocs(): Promise<StudyDoc[]> {
  return (await get<StudyDoc[]>(KEY_DOCS)) ?? []
}

export async function saveDocs(docs: StudyDoc[]): Promise<void> {
  await set(KEY_DOCS, docs)
  emit()
}

export async function loadSettings(): Promise<Settings> {
  return (
    (await get<Settings>(KEY_SETTINGS)) ?? {
      reminderTime: '20:00',
      enableNotifications: false,
    }
  )
}

export async function saveSettings(settings: Settings): Promise<void> {
  await set(KEY_SETTINGS, settings)
  emit()
}

