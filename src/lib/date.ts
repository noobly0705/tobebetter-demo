import dayjs from 'dayjs'

export function todayKey(): string {
  return dayjs().format('YYYY-MM-DD')
}

export function hmToNextDelayMs(hm: string): number {
  const [hRaw, mRaw] = hm.split(':')
  const h = Number(hRaw)
  const m = Number(mRaw)

  const now = dayjs()
  let target = now.hour(h).minute(m).second(0).millisecond(0)
  if (target.isBefore(now)) target = target.add(1, 'day')
  return target.valueOf() - now.valueOf()
}

