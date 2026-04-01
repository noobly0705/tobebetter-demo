export type ID = string

export type Milestone = {
  id: ID
  title: string
  done: boolean
  order: number
  createdAt: number
}

export type Goal = {
  id: ID
  title: string
  createdAt: number
  archived: boolean
  todayPlan: string
  milestones: Milestone[]
}

export type StudyDoc = {
  id: ID
  name: string
  type: string
  size: number
  addedAt: number
  goalId?: ID
  blob: Blob
}

export type Settings = {
  reminderTime: string // "HH:mm"
  enableNotifications: boolean
  lastReminderShownKey?: string // "YYYY-MM-DD"
}

