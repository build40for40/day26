import type { ScoreSubmission } from '@day26/shared'

const API = `${import.meta.env.BASE_URL}api`

export interface LeaderboardRow {
  name: string
  totalMs: number
}

export async function fetchLeaderboard(date: string): Promise<LeaderboardRow[]> {
  const res = await fetch(`${API}/leaderboard?date=${encodeURIComponent(date)}`)
  if (!res.ok) throw new Error("The leaderboard isn't loading right now.")
  return ((await res.json()) as { scores: LeaderboardRow[] }).scores
}

export async function postScore(score: ScoreSubmission, token: string): Promise<'created' | 'already-posted'> {
  const res = await fetch(`${API}/scores`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...score, totalMs: Math.round(score.totalMs) }),
  })
  if (res.status === 409) return 'already-posted'
  if (res.ok) return 'created'
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  throw new Error(body?.error ?? "Your score didn't save. Try again.")
}
