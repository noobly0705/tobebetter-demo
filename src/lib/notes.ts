import { get, set } from 'idb-keyval'

function keyForDoc(docId: string) {
  return `ss:note:v1:${docId}`
}

function keyForPlan(goalId: string) {
  return `ss:plan-note:v1:${goalId}`
}

function keyForBookmarks(docId: string) {
  return `ss:bookmarks:v1:${docId}`
}

function keyForLastPage(docId: string) {
  return `ss:lastpage:v1:${docId}`
}

export type Bookmark = {
  id: string
  page: number
  label: string
  createdAt: number
}

export async function loadDocNote(docId: string): Promise<string> {
  return (await get<string>(keyForDoc(docId))) ?? ''
}

export async function saveDocNote(docId: string, note: string): Promise<void> {
  await set(keyForDoc(docId), note)
}

export async function loadPlanNote(goalId: string): Promise<string> {
  return (await get<string>(keyForPlan(goalId))) ?? ''
}

export async function savePlanNote(goalId: string, note: string): Promise<void> {
  await set(keyForPlan(goalId), note)
}

export async function loadBookmarks(docId: string): Promise<Bookmark[]> {
  return (await get<Bookmark[]>(keyForBookmarks(docId))) ?? []
}

export async function saveBookmarks(docId: string, bookmarks: Bookmark[]): Promise<void> {
  await set(keyForBookmarks(docId), bookmarks)
}

export async function loadLastPage(docId: string): Promise<number | null> {
  const n = await get<number>(keyForLastPage(docId))
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

export async function saveLastPage(docId: string, page: number): Promise<void> {
  if (!Number.isFinite(page) || page <= 0) return
  await set(keyForLastPage(docId), Math.floor(page))
}

