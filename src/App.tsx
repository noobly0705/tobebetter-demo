import { useEffect, useMemo, useRef, useState } from 'react'
import { uid } from './lib/id'
import { hmToNextDelayMs, todayKey } from './lib/date'
import type { Goal, Milestone, StudyDoc } from './lib/types'
import {
  loadBookmarks,
  loadDocNote,
  loadLastPage,
  loadPlanNote,
  saveBookmarks,
  saveDocNote,
  saveLastPage,
  savePlanNote,
  type Bookmark,
} from './lib/notes'
import {
  loadDocs,
  loadGoals,
  loadSettings,
  saveDocs,
  saveGoals,
  saveSettings,
} from './lib/storage'
import { useDocs, useGoals, useSettings } from './lib/useStore'

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n))
}

function goalProgress(goal: Goal) {
  if (goal.milestones.length === 0) return 0
  const done = goal.milestones.filter((m) => m.done).length
  return clamp01(done / goal.milestones.length)
}

function ProgressBar({ value }: { value: number }) {
  const pct = Math.round(clamp01(value) * 100)
  return (
    <div className="w-full">
      <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-200/70 dark:bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-teal-400 to-emerald-400"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
        {pct}%
      </div>
    </div>
  )
}

function Modal({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean
  title: string
  children: React.ReactNode
  onClose: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
        aria-label="关闭弹窗"
      />
      <div className="relative w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-black/5 dark:bg-zinc-950 dark:ring-white/10">
        <div className="flex items-start justify-between gap-3">
          <div className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {title}
          </div>
          <button
            className="rounded-lg px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
            onClick={onClose}
          >
            关闭
          </button>
        </div>
        <div className="mt-4 text-sm text-zinc-700 dark:text-zinc-300">
          {children}
        </div>
      </div>
    </div>
  )
}

function Section({
  title,
  children,
  right,
}: {
  title: string
  children: React.ReactNode
  right?: React.ReactNode
}) {
  return (
    <section className="rounded-2xl bg-white/70 p-5 shadow-sm ring-1 ring-zinc-200/70 backdrop-blur-sm dark:bg-zinc-950/30 dark:ring-white/10">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide text-zinc-950 dark:text-zinc-100">
          {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  )
}

export default function App() {
  const goals = useGoals()
  const docs = useDocs()
  const settings = useSettings()

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ss:theme')
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light'
  })

  const [view, setView] = useState<'home' | 'plan' | 'study'>('home')
  const [activeGoalId, setActiveGoalId] = useState<string | null>(null)
  const [activeDocId, setActiveDocId] = useState<string | null>(null)
  const activeGoal = useMemo(() => {
    if (!goals) return null
    const alive = goals.filter((g) => !g.archived)
    if (alive.length === 0) return null
    return alive.find((g) => g.id === activeGoalId) ?? alive[0]
  }, [goals, activeGoalId])

  const activeDoc = useMemo(() => {
    if (!docs || !activeDocId) return null
    return docs.find((d) => d.id === activeDocId) ?? null
  }, [docs, activeDocId])

  const [newGoalTitle, setNewGoalTitle] = useState('')
  const [newTodayPlan, setNewTodayPlan] = useState('')
  const [createPlanOpen, setCreatePlanOpen] = useState(false)

  const [newMilestoneTitle, setNewMilestoneTitle] = useState('')

  const [reminderOpen, setReminderOpen] = useState(false)
  const [reminderBody, setReminderBody] = useState<string>('')

  const timerRef = useRef<number | null>(null)
  const docUrlRef = useRef<string | null>(null)
  const noteSaveTimerRef = useRef<number | null>(null)
  const planNoteSaveTimerRef = useRef<number | null>(null)

  const [docUrl, setDocUrl] = useState<string>('')
  const [pdfPage, setPdfPage] = useState<number>(1)
  const [pdfPageInput, setPdfPageInput] = useState<string>('1')
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([])
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('')
  const [noteMode, setNoteMode] = useState<'doc' | 'plan' | 'summary'>('doc')
  const [note, setNote] = useState('')
  const [planNote, setPlanNote] = useState('')
  const [summaryNote, setSummaryNote] = useState('')
  const [noteStatus, setNoteStatus] = useState<'idle' | 'saving' | 'saved'>('idle')

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    const onAppInstalled = () => {
      setIsInstalled(true)
      setInstallPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    localStorage.setItem('ss:theme', theme)
  }, [theme])

  useEffect(() => {
    if (!settings) return
    if (timerRef.current) window.clearTimeout(timerRef.current)

    const schedule = async () => {
      const delay = hmToNextDelayMs(settings.reminderTime)
      timerRef.current = window.setTimeout(async () => {
        const s = await loadSettings()
        const today = todayKey()
        if (s.lastReminderShownKey !== today) {
          s.lastReminderShownKey = today
          await saveSettings(s)

          const gs = await loadGoals()
          const alive = gs.filter((g) => !g.archived)
          const g = alive[0]
          const body = g
            ? `今日目标：${g.title}\n\n今天计划：${g.todayPlan || '（未填写）'}`
            : '你今天还没有创建学习目标。'

          setReminderBody(body)
          setReminderOpen(true)

          if (s.enableNotifications && 'Notification' in window) {
            if (Notification.permission === 'granted') {
              new Notification('ToBeBetter', { body })
            }
          }
        }
        void schedule()
      }, delay)
    }

    void schedule()
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [settings])

  useEffect(() => {
    // 进入/切换学习文档时：加载笔记 & 生成 objectURL
    if (docUrlRef.current) {
      URL.revokeObjectURL(docUrlRef.current)
      docUrlRef.current = null
    }
    if (!activeDoc || view !== 'study') return

    docUrlRef.current = URL.createObjectURL(activeDoc.blob)
    window.setTimeout(() => setDocUrl(docUrlRef.current ?? ''), 0)
    window.setTimeout(() => {
      setNoteStatus('idle')
      setNoteMode('doc')
      setNote('')
      setPlanNote('')
      setSummaryNote('')
      setPdfPage(1)
      setPdfPageInput('1')
      setBookmarks([])
      setNewBookmarkLabel('')
    }, 0)
    ;(async () => {
      const n = await loadDocNote(activeDoc.id)
      setNote(n)
      if (activeGoal) {
        const pn = await loadPlanNote(activeGoal.id)
        setPlanNote(pn)
      }
      const b = await loadBookmarks(activeDoc.id)
      setBookmarks(b)
      const last = await loadLastPage(activeDoc.id)
      if (activeDoc.type === 'application/pdf' && last && last > 0) {
        setPdfPage(last)
        setPdfPageInput(String(last))
      }
    })()

    return () => {
      if (docUrlRef.current) URL.revokeObjectURL(docUrlRef.current)
      docUrlRef.current = null
      window.setTimeout(() => setDocUrl(''), 0)
    }
  }, [activeDoc, view, activeGoal])

  function pdfUrlWithPage(baseUrl: string, page: number) {
    const p = Math.max(1, Math.floor(page))
    return `${baseUrl}#page=${p}`
  }

  function goToPdfPage(page: number) {
    const p = Math.max(1, Math.floor(page))
    setPdfPage(p)
    setPdfPageInput(String(p))
    if (activeDoc) void saveLastPage(activeDoc.id, p)
  }

  async function addBookmark() {
    if (!activeDoc || activeDoc.type !== 'application/pdf') return
    const label = newBookmarkLabel.trim() || `第 ${pdfPage} 页`
    const bm: Bookmark = {
      id: uid('bm'),
      page: pdfPage,
      label,
      createdAt: Date.now(),
    }
    const next = [bm, ...bookmarks].sort((a, b) => b.createdAt - a.createdAt)
    setBookmarks(next)
    setNewBookmarkLabel('')
    await saveBookmarks(activeDoc.id, next)
  }

  async function removeBookmark(id: string) {
    if (!activeDoc) return
    const next = bookmarks.filter((b) => b.id !== id)
    setBookmarks(next)
    await saveBookmarks(activeDoc.id, next)
  }

  useEffect(() => {
    // 笔记自动保存（防抖）
    if (view !== 'study' || !activeDoc) return
    if (noteSaveTimerRef.current) window.clearTimeout(noteSaveTimerRef.current)
    noteSaveTimerRef.current = window.setTimeout(async () => {
      await saveDocNote(activeDoc.id, note)
      setNoteStatus('saved')
    }, 500)

    return () => {
      if (noteSaveTimerRef.current) window.clearTimeout(noteSaveTimerRef.current)
    }
  }, [note, view, activeDoc])
  useEffect(() => {
    if (view !== 'study' || !activeGoal) return
    if (planNoteSaveTimerRef.current) window.clearTimeout(planNoteSaveTimerRef.current)
    planNoteSaveTimerRef.current = window.setTimeout(async () => {
      await savePlanNote(activeGoal.id, planNote)
    }, 500)
    return () => {
      if (planNoteSaveTimerRef.current) window.clearTimeout(planNoteSaveTimerRef.current)
    }
  }, [planNote, view, activeGoal])

  async function buildPlanSummary() {
    if (!activeGoal) return
    const list = (docs ?? []).filter((d) => d.goalId === activeGoal.id)
    const parts: string[] = []
    for (const d of list) {
      const n = (await loadDocNote(d.id)).trim()
      if (!n) continue
      parts.push(`【${d.name}】\n${n}`)
    }
    setSummaryNote(parts.join('\n\n'))
    setNoteMode('summary')
  }

  async function createGoal() {
    const title = newGoalTitle.trim()
    if (!title) return

    const goal: Goal = {
      id: uid('goal'),
      title,
      createdAt: Date.now(),
      archived: false,
      todayPlan: newTodayPlan.trim(),
      milestones: [],
    }
    const current = await loadGoals()
    await saveGoals([goal, ...current])
    setActiveGoalId(goal.id)
    setNewGoalTitle('')
    setNewTodayPlan('')
    setCreatePlanOpen(false)
    setView('plan')
  }

  async function archiveGoal(id: string) {
    const current = await loadGoals()
    await saveGoals(
      current.map((g) => (g.id === id ? { ...g, archived: true } : g)),
    )
    setActiveGoalId(null)
    setView('home')
  }

  async function unarchiveGoal(id: string) {
    const current = await loadGoals()
    await saveGoals(
      current.map((g) => (g.id === id ? { ...g, archived: false } : g)),
    )
    setActiveGoalId(id)
  }

  async function updateGoal(patch: Partial<Goal> & { id: string }) {
    const current = await loadGoals()
    await saveGoals(current.map((g) => (g.id === patch.id ? { ...g, ...patch } : g)))
  }

  async function addMilestone() {
    if (!activeGoal) return
    const title = newMilestoneTitle.trim()
    if (!title) return
    const ms: Milestone = {
      id: uid('ms'),
      title,
      done: false,
      order: activeGoal.milestones.length,
      createdAt: Date.now(),
    }
    await updateGoal({
      id: activeGoal.id,
      milestones: [...activeGoal.milestones, ms],
    })
    setNewMilestoneTitle('')
  }

  async function toggleMilestone(id: string) {
    if (!activeGoal) return
    await updateGoal({
      id: activeGoal.id,
      milestones: activeGoal.milestones.map((m) =>
        m.id === id ? { ...m, done: !m.done } : m,
      ),
    })
  }

  async function removeMilestone(id: string) {
    if (!activeGoal) return
    await updateGoal({
      id: activeGoal.id,
      milestones: activeGoal.milestones.filter((m) => m.id !== id),
    })
  }

  async function importDocs(files: FileList | null) {
    if (!files || files.length === 0) return
    const current = await loadDocs()
    const toAdd: StudyDoc[] = []
    for (const f of Array.from(files)) {
      toAdd.push({
        id: uid('doc'),
        name: f.name,
        type: f.type || 'application/octet-stream',
        size: f.size,
        addedAt: Date.now(),
        goalId: activeGoal?.id,
        blob: f,
      })
    }
    await saveDocs([...toAdd, ...current])
  }

  async function deleteDoc(id: string) {
    const current = await loadDocs()
    await saveDocs(current.filter((d) => d.id !== id))
  }

  function downloadDoc(d: StudyDoc) {
    const url = URL.createObjectURL(d.blob)
    const a = document.createElement('a')
    a.href = url
    a.download = d.name
    a.rel = 'noreferrer'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function requestNotifyPermission() {
    if (!('Notification' in window)) return
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') return
    const s = await loadSettings()
    s.enableNotifications = true
    await saveSettings(s)
  }

  async function setReminderTime(hm: string) {
    const s = await loadSettings()
    s.reminderTime = hm
    await saveSettings(s)
  }

  async function setEnableNotifications(v: boolean) {
    const s = await loadSettings()
    s.enableNotifications = v
    await saveSettings(s)
  }

  const aliveGoals = goals?.filter((g) => !g.archived) ?? []
  const archivedGoals = goals?.filter((g) => g.archived) ?? []
  const activeDocs = (docs ?? []).filter((d) => !activeGoal?.id || d.goalId === activeGoal.id)

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-white to-emerald-100 px-4 py-10 text-zinc-800 dark:from-black dark:via-zinc-950 dark:to-emerald-950 dark:text-zinc-100">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-black dark:text-white">
              ToBeBetter
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="group relative h-10 w-[92px] rounded-full bg-white/70 p-1 ring-1 ring-zinc-200/70 backdrop-blur-sm hover:bg-white dark:bg-white/10 dark:ring-white/10 dark:hover:bg-white/15"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="切换明暗模式"
              title="切换明暗模式"
            >
              <span
                className={`absolute top-1 h-8 w-10 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-all dark:bg-zinc-950 dark:ring-white/10 ${
                  theme === 'dark' ? 'left-1' : 'left-[44px]'
                }`}
              />
              <span className="relative z-10 grid h-full w-full grid-cols-2 place-items-center text-[11px] font-semibold tracking-wide text-zinc-700 dark:text-zinc-200">
                <span className={theme === 'dark' ? 'text-zinc-900 dark:text-zinc-100' : ''}>
                  暗
                </span>
                <span className={theme === 'dark' ? '' : 'text-zinc-900 dark:text-zinc-100'}>
                  明
                </span>
              </span>
            </button>
            {view !== 'home' ? (
              <button
                className="rounded-xl bg-white/70 px-4 py-2 text-sm font-semibold text-zinc-800 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10 dark:hover:bg-zinc-950/50"
                onClick={() => {
                  setView('home')
                  setActiveDocId(null)
                }}
              >
                返回首页
              </button>
            ) : null}
          </div>
        </header>

        {view === 'home' ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <button
              className="group relative overflow-hidden rounded-[28px] bg-white/70 p-6 text-left ring-1 ring-zinc-200/70 backdrop-blur-sm transition hover:bg-white dark:bg-zinc-950/25 dark:ring-white/10 dark:hover:bg-zinc-950/35"
              onClick={() => setCreatePlanOpen(true)}
            >
              <div className="absolute -right-20 -top-24 h-56 w-56 rounded-full bg-emerald-200/50 blur-2xl transition group-hover:bg-emerald-200/70 dark:bg-emerald-300/10 dark:group-hover:bg-emerald-300/15" />
              <div className="absolute -left-24 -bottom-20 h-56 w-56 rounded-full bg-sky-200/60 blur-2xl transition group-hover:bg-sky-200/80 dark:bg-sky-300/10 dark:group-hover:bg-sky-300/15" />
              <div className="relative">
                <div className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  新建学习计划
                </div>
                <div className="mt-2 text-sm text-zinc-700 dark:text-zinc-400">
                  点击开始
                </div>
              </div>
            </button>

            <Section
              title="既往学习计划"
              right={
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  进行中 {aliveGoals.length} · 已归档 {archivedGoals.length}
                </div>
              }
            >
              <div className="space-y-2">
                {goals && goals.length === 0 ? (
                  <div className="rounded-xl bg-white/60 p-4 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                    暂无学习计划
                  </div>
                ) : (
                  <>
                    <div className="text-xs font-semibold tracking-wide text-zinc-600 dark:text-zinc-400">
                      进行中
                    </div>
                    {aliveGoals.length === 0 ? (
                      <div className="rounded-xl bg-white/60 p-3 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                        无
                      </div>
                    ) : (
                      aliveGoals.map((g) => (
                        <div
                          key={g.id}
                          className="flex items-start justify-between gap-3 rounded-2xl bg-white/70 p-4 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:ring-white/10"
                        >
                          <button
                            className="min-w-0 flex-1 text-left"
                            onClick={() => {
                              setActiveGoalId(g.id)
                              setView('plan')
                            }}
                          >
                            <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {g.title}
                            </div>
                            <div className="mt-2">
                              <ProgressBar value={goalProgress(g)} />
                            </div>
                          </button>
                          <button
                            className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-zinc-950/40 dark:text-zinc-200 dark:ring-white/10 dark:hover:bg-zinc-950/60"
                            onClick={() => void archiveGoal(g.id)}
                          >
                            归档
                          </button>
                        </div>
                      ))
                    )}

                    <div className="mt-4 text-xs font-semibold tracking-wide text-zinc-600 dark:text-zinc-400">
                      已归档
                    </div>
                    {archivedGoals.length === 0 ? (
                      <div className="rounded-xl bg-white/60 p-3 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                        无
                      </div>
                    ) : (
                      archivedGoals.map((g) => (
                        <div
                          key={g.id}
                          className="flex items-start justify-between gap-3 rounded-2xl bg-white/60 p-4 ring-1 ring-zinc-200/70 dark:bg-zinc-950/20 dark:ring-white/10"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                              {g.title}
                            </div>
                            <div className="mt-2">
                              <ProgressBar value={goalProgress(g)} />
                            </div>
                          </div>
                          <button
                            className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-zinc-950/40 dark:text-zinc-200 dark:ring-white/10 dark:hover:bg-zinc-950/60"
                            onClick={() => void unarchiveGoal(g.id)}
                          >
                            恢复
                          </button>
                        </div>
                      ))
                    )}
                  </>
                )}
              </div>
            </Section>
          </div>
        ) : view === 'plan' ? (
          <div className="space-y-4">
            {!activeGoal ? (
              <Section title="学习计划">
                <div className="rounded-xl bg-white/60 p-4 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                  未找到学习计划。请返回首页选择或新建。
                </div>
              </Section>
            ) : (
              <>
                <Section
                  title="学习计划"
                  right={
                    <div className="flex items-center gap-2">
                      <button
                        className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                        onClick={() => {
                          const body = `今日计划：${activeGoal.todayPlan || '（未填写）'}`
                          setReminderBody(body)
                          setReminderOpen(true)
                        }}
                      >
                        立即提醒
                      </button>
                      <button
                        className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-800 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                        onClick={() => void archiveGoal(activeGoal.id)}
                      >
                        归档计划
                      </button>
                    </div>
                  }
                >
                  <div className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    {activeGoal.title}
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={goalProgress(activeGoal)} />
                  </div>
                </Section>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Section title="提醒设置">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                        每日提醒时间
                      </label>
                      <input
                        type="time"
                        value={settings?.reminderTime ?? '20:00'}
                        onChange={(e) => void setReminderTime(e.target.value)}
                        className="rounded-xl bg-white/70 px-3 py-2 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/30 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                      />
                      <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                        <input
                          type="checkbox"
                          checked={settings?.enableNotifications ?? false}
                          onChange={(e) => void setEnableNotifications(e.target.checked)}
                        />
                        通知
                      </label>
                      <button
                        className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                        onClick={() => void requestNotifyPermission()}
                      >
                        授权通知
                      </button>
                    </div>
                    {isInstalled ? (
                      <div className="mt-3 text-xs text-emerald-700 dark:text-emerald-300">
                        已安装为应用（独立窗口 + 离线缓存）。
                      </div>
                    ) : installPrompt ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                          onClick={async () => {
                            const p = installPrompt
                            if (!p) return
                            await p.prompt()
                            const res = await p.userChoice
                            if (res.outcome !== 'accepted') return
                            setInstallPrompt(null)
                            setIsInstalled(true)
                          }}
                        >
                          安装
                        </button>
                      </div>
                    ) : null}
                  </Section>

                  <Section title="今日计划（可编辑）">
                    <textarea
                      value={activeGoal.todayPlan}
                      onChange={(e) =>
                        void updateGoal({ id: activeGoal.id, todayPlan: e.target.value })
                      }
                      rows={7}
                      placeholder="例如：阅读第 2 章 30 页 + 习题 1-10 + 做错题复盘"
                      className="w-full resize-none rounded-2xl bg-white/70 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/30 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                    />
                  </Section>

                  <Section title="里程碑">
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={newMilestoneTitle}
                        onChange={(e) => setNewMilestoneTitle(e.target.value)}
                        placeholder="新增里程碑：例如 完成第 1 章习题"
                        className="min-w-[220px] flex-1 rounded-2xl bg-white/70 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/30 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                      />
                      <button
                        className="rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500"
                        onClick={() => void addMilestone()}
                      >
                        添加
                      </button>
                    </div>

                    <div className="mt-3 space-y-2">
                      {activeGoal.milestones.length === 0 ? (
                        <div className="rounded-xl bg-white/60 p-3 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                          还没有里程碑。把计划拆成可勾选的小步骤，会更容易坚持。
                        </div>
                      ) : (
                        activeGoal.milestones
                          .slice()
                          .sort((a, b) => a.order - b.order)
                          .map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 p-3 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:ring-white/10"
                            >
                              <label className="flex min-w-0 flex-1 items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={m.done}
                                  onChange={() => void toggleMilestone(m.id)}
                                />
                                <span
                                  className={`truncate text-sm ${
                                    m.done
                                      ? 'text-zinc-500 line-through dark:text-zinc-400'
                                      : 'text-zinc-900 dark:text-zinc-100'
                                  }`}
                                >
                                  {m.title}
                                </span>
                              </label>
                              <button
                                className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                                onClick={() => void removeMilestone(m.id)}
                              >
                                删除
                              </button>
                            </div>
                          ))
                      )}
                    </div>
                  </Section>

                  <Section
                    title="学习文档"
                    right={
                      <label className="cursor-pointer rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10">
                        导入
                        <input
                          type="file"
                          className="hidden"
                          multiple
                          onChange={(e) => void importDocs(e.target.files)}
                        />
                      </label>
                    }
                  >
                    <div className="space-y-2">
                      {activeDocs.length === 0 ? (
                        <div className="rounded-xl bg-white/60 p-3 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                          暂无文档。导入后的文件会保存在本地浏览器存储中。
                        </div>
                      ) : (
                        activeDocs.map((d) => {
                          return (
                            <div
                              key={d.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/70 p-4 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:ring-white/10"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                  {d.name}
                                </div>
                                <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                                  {d.type || 'unknown'} · {Math.round(d.size / 1024)} KB
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-800 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                                  onClick={() => {
                                    setActiveDocId(d.id)
                                    setView('study')
                                  }}
                                >
                                  学习
                                </button>
                                <button
                                  className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                                  onClick={() => downloadDoc(d)}
                                >
                                  下载
                                </button>
                                <button
                                  className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                                  onClick={() => void deleteDoc(d.id)}
                                >
                                  删除
                                </button>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </Section>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {!activeDoc ? (
              <Section title="学习">
                <div className="rounded-xl bg-white/60 p-4 text-sm text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:text-zinc-300 dark:ring-white/10">
                  未选择文档
                </div>
              </Section>
            ) : (
              <>
                <Section
                  title="学习"
                  right={
                    <div className="flex items-center gap-2">
                      <button
                        className="rounded-xl bg-white/70 px-3 py-2 text-xs font-semibold text-zinc-800 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                        onClick={() => setView('plan')}
                      >
                        返回计划
                      </button>
                      <button
                        className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                        onClick={() => downloadDoc(activeDoc)}
                      >
                        下载
                      </button>
                    </div>
                  }
                >
                  <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {activeDoc.name}
                  </div>
                </Section>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                  <section className="lg:col-span-3 rounded-2xl bg-white/70 p-4 ring-1 ring-zinc-200/70 backdrop-blur-sm dark:bg-zinc-950/30 dark:ring-white/10">
                    {activeDoc.type === 'application/pdf' ? (
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                            页码
                          </div>
                          <input
                            value={pdfPageInput}
                            inputMode="numeric"
                            onChange={(e) => setPdfPageInput(e.target.value.replace(/[^\d]/g, ''))}
                            onKeyDown={(e) => {
                              if (e.key !== 'Enter') return
                              const n = Number(pdfPageInput)
                              if (Number.isFinite(n) && n > 0) goToPdfPage(n)
                            }}
                            className="h-9 w-20 rounded-xl bg-white/80 px-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/20 dark:text-zinc-100 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                          />
                          <button
                            className="h-9 rounded-xl bg-white/70 px-3 text-xs font-semibold text-zinc-800 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
                            onClick={() => {
                              const n = Number(pdfPageInput)
                              if (Number.isFinite(n) && n > 0) goToPdfPage(n)
                            }}
                          >
                            跳转
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            value={newBookmarkLabel}
                            onChange={(e) => setNewBookmarkLabel(e.target.value)}
                            placeholder="书签备注（可选）"
                            className="h-9 w-48 max-w-full rounded-xl bg-white/80 px-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/20 dark:text-zinc-100 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                          />
                          <button
                            className="h-9 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
                            onClick={() => void addBookmark()}
                          >
                            加书签
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <div className="h-[70vh] w-full overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200/70 dark:bg-black dark:ring-white/10">
                      {activeDoc.type === 'application/pdf' ? (
                        <object
                          data={docUrl ? pdfUrlWithPage(docUrl, pdfPage) : ''}
                          type="application/pdf"
                          className="h-full w-full"
                        />
                      ) : activeDoc.type.startsWith('image/') ? (
                        <img
                          src={docUrl}
                          alt={activeDoc.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center p-6 text-sm text-zinc-600 dark:text-zinc-300">
                          当前类型暂不支持内嵌预览
                        </div>
                      )}
                    </div>

                    {activeDoc.type === 'application/pdf' ? (
                      <div className="mt-3 space-y-2">
                        {bookmarks.length === 0 ? null : (
                          <div className="flex flex-wrap items-center gap-2">
                            {bookmarks
                              .slice()
                              .sort((a, b) => b.createdAt - a.createdAt)
                              .slice(0, 12)
                              .map((b) => (
                                <div
                                  key={b.id}
                                  className="flex items-center gap-1 rounded-full bg-white/70 px-2 py-1 text-xs ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:ring-white/10"
                                >
                                  <button
                                    className="font-semibold text-zinc-800 hover:underline dark:text-zinc-100"
                                    onClick={() => goToPdfPage(b.page)}
                                  >
                                    {b.label}
                                  </button>
                                  <button
                                    className="px-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                                    onClick={() => void removeBookmark(b.id)}
                                    aria-label="删除书签"
                                    title="删除书签"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </section>

                  <section className="lg:col-span-2 rounded-2xl bg-white/70 p-4 ring-1 ring-zinc-200/70 backdrop-blur-sm dark:bg-zinc-950/30 dark:ring-white/10">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-full bg-white/70 p-1 text-xs ring-1 ring-zinc-200/70 dark:bg-zinc-950/30 dark:ring-white/10">
                        <button
                          className={`rounded-full px-3 py-1 font-semibold ${
                            noteMode === 'doc'
                              ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-black/5 dark:bg-zinc-950 dark:text-zinc-100 dark:ring-white/10'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
                          }`}
                          onClick={() => setNoteMode('doc')}
                        >
                          文档
                        </button>
                        <button
                          className={`rounded-full px-3 py-1 font-semibold ${
                            noteMode === 'plan'
                              ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-black/5 dark:bg-zinc-950 dark:text-zinc-100 dark:ring-white/10'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
                          }`}
                          onClick={() => setNoteMode('plan')}
                        >
                          计划
                        </button>
                        <button
                          className={`rounded-full px-3 py-1 font-semibold ${
                            noteMode === 'summary'
                              ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-black/5 dark:bg-zinc-950 dark:text-zinc-100 dark:ring-white/10'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100'
                          }`}
                          onClick={() => void buildPlanSummary()}
                          disabled={!activeGoal}
                        >
                          汇总
                        </button>
                      </div>

                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {noteMode === 'doc'
                          ? noteStatus === 'saving'
                            ? '保存中'
                            : noteStatus === 'saved'
                              ? '已保存'
                              : ''
                          : ''}
                      </div>
                    </div>

                    {noteMode === 'doc' ? (
                      <textarea
                        value={note}
                        onChange={(e) => {
                          setNoteStatus('saving')
                          setNote(e.target.value)
                        }}
                        className="h-[70vh] w-full resize-none rounded-2xl bg-white/80 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/20 dark:text-zinc-100 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                        placeholder="文档笔记…"
                      />
                    ) : noteMode === 'plan' ? (
                      <textarea
                        value={planNote}
                        onChange={(e) => setPlanNote(e.target.value)}
                        className="h-[70vh] w-full resize-none rounded-2xl bg-white/80 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/20 dark:text-zinc-100 dark:ring-white/10 dark:focus:ring-emerald-300/20"
                        placeholder="计划笔记…"
                      />
                    ) : (
                      <textarea
                        value={summaryNote}
                        readOnly
                        className="h-[70vh] w-full resize-none rounded-2xl bg-white/60 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none dark:bg-zinc-950/10 dark:text-zinc-100 dark:ring-white/10"
                        placeholder="点击“汇总”生成当前计划下的文档笔记汇总"
                      />
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <Modal open={createPlanOpen} title="新建学习计划" onClose={() => setCreatePlanOpen(false)}>
        <div className="space-y-3">
          <input
            value={newGoalTitle}
            onChange={(e) => setNewGoalTitle(e.target.value)}
            placeholder="计划标题（例如：两周搞定 React 基础 + 实战）"
            className="w-full rounded-2xl bg-white/80 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/30 dark:ring-white/10 dark:focus:ring-emerald-300/20"
          />
          <textarea
            value={newTodayPlan}
            onChange={(e) => setNewTodayPlan(e.target.value)}
            placeholder="今天计划（会用于每日提醒）"
            rows={5}
            className="w-full resize-none rounded-2xl bg-white/80 px-4 py-3 text-sm ring-1 ring-zinc-200/70 focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:bg-zinc-950/30 dark:ring-white/10 dark:focus:ring-emerald-300/20"
          />
          <div className="flex flex-wrap gap-2">
            <button
              className="rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500"
              onClick={() => void createGoal()}
            >
              创建并进入
            </button>
            <button
              className="rounded-2xl bg-white/70 px-4 py-3 text-sm font-semibold text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white dark:bg-zinc-950/30 dark:text-zinc-100 dark:ring-white/10"
              onClick={() => setCreatePlanOpen(false)}
            >
              取消
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={reminderOpen}
        title="今日学习提醒"
        onClose={() => setReminderOpen(false)}
      >
        <div className="whitespace-pre-wrap">{reminderBody}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          {activeGoal ? (
            <button
              className="rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              onClick={async () => {
                // 这里用“快速完成”把所有里程碑标记为 done，方便演示/冲刺场景
                const current = await loadGoals()
                const g = current.find((x) => x.id === activeGoal.id)
                if (!g) return
                await saveGoals(
                  current.map((x) =>
                    x.id === g.id
                      ? { ...x, milestones: x.milestones.map((m) => ({ ...m, done: true })) }
                      : x,
                  ),
                )
                setReminderOpen(false)
              }}
            >
              今日目标完成（全部里程碑置为完成）
            </button>
          ) : null}
          <button
            className="rounded-xl bg-zinc-900 px-3 py-2 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            onClick={() => setReminderOpen(false)}
          >
            我知道了
          </button>
        </div>
      </Modal>
    </div>
  )
}
