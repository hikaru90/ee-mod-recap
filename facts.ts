import type { RecapFacts, RecapMember, RecapReader } from './types'
import { dayRange, localTime } from './time'

/**
 * The facts of one recap, picked by code (never by the model): the member's own registry reads —
 * the same read tools the dashboard (dashboard.inbox) uses, as the member, so they see exactly what
 * they may see — filtered to the window since their last recap. It leads with where things stand:
 * the main projects (memory.company_projects: their GTD state, next action, who has open tasks in
 * them, picked and ordered by structure — Roadmap, focus rank, recent closures — never by a model),
 * then the latest updates by content: what was written in the busiest chats, the calls' shared
 * recaps, and what changed files now say. Observations only, what a camera could have seen; no
 * judgment of anybody. A switched-off module's section
 * is null and its tools are not run. A read that fails fails the recap (it is retried), never a
 * silently thinner recap.
 */

export type FactsDeps = { read: RecapReader; active: (moduleId: string) => Promise<boolean> }
export type FactsWindow = { from: Date; to: Date; timeZone: string; day: string }

/** How many titles a list carries (the counts stay complete). */
const MAX_ITEMS = 5
/** Co-workers whose runs are read, and runs per co-worker (as the dashboard reads them). */
const MAX_COWORKERS = 12
const RUNS_PER_COWORKER = 20

const within = (at: string | Date | null | undefined, w: FactsWindow) => {
  if (at === null || at === undefined) return false
  const t = new Date(at).getTime()
  return t >= w.from.getTime() && t < w.to.getTime()
}

type Conversation = { id: string; kind?: 'channel' | 'dm'; title: string; unread?: number }

/** Main projects listed; conversations, messages per conversation and files read for content. */
const MAX_PROJECTS = 5
const MAX_CHATS = 4
const CHAT_READ = 30
const MESSAGES_PER_CHAT = 12
const MESSAGE_CHARS = 280
const MAX_FILE_READS = 3
const EXCERPT_CHARS = 1200
/** Formats drive.read gives as text (modules/drive: Markdown, CSV, plain text, PDF, Word, PowerPoint). */
const TEXT_FORMATS = new Set(['md', 'markdown', 'csv', 'txt', 'pdf', 'docx', 'pptx'])

const clip = (text: string, n: number) => (text.length > n ? `${text.slice(0, n)}…` : text)

type Project = {
  label: string
  owner: { id: string; name: string }
  roadmap: boolean
  focusRank: number | null
  deadline: string | null
  milestones: Array<{ label: string; date: string | null; done: boolean }>
  people: Array<{ id: string; name: string; open: number }>
  nextAction: { title: string; responsibleId: string } | null
  closedThisWeek: number
  completedAt: string | null
  gtdGroup: 'stalled' | 'active' | 'waiting' | 'someday' | 'done'
}

async function projects(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts['projects']> {
  const { projects: list } = await d.read<{ projects: Project[] }>(member, 'memory.company_projects', {
    from: w.from.toISOString(),
    to: w.to.toISOString(),
  })
  const open = list.filter((p): p is Project & { gtdGroup: 'active' | 'waiting' | 'stalled' } =>
    p.gtdGroup === 'active' || p.gtdGroup === 'waiting' || p.gtdGroup === 'stalled',
  )
  // Main = the Roadmap, then the focus order the company set, then where work closed lately.
  const rank = (p: Project) => (p.roadmap ? -1 : (p.focusRank ?? Number.MAX_SAFE_INTEGER))
  const main = [...open]
    .sort((a, b) => rank(a) - rank(b) || b.closedThisWeek - a.closedThisWeek || a.label.localeCompare(b.label))
    .slice(0, MAX_PROJECTS)
    .map((p) => {
      const milestone = p.milestones.find((m) => !m.done) ?? null
      const responsible = p.nextAction
        ? (p.people.find((x) => x.id === p.nextAction?.responsibleId)?.name ?? (p.nextAction.responsibleId === p.owner.id ? p.owner.name : null))
        : null
      return {
        label: p.label,
        state: p.gtdGroup,
        roadmap: p.roadmap,
        focus: p.focusRank !== null,
        deadline: p.deadline,
        nextMilestone: milestone ? { label: milestone.label, date: milestone.date } : null,
        nextAction: p.nextAction && responsible ? { title: p.nextAction.title, with: responsible } : null,
        workingOn: p.people.filter((x) => x.open > 0).map((x) => ({ name: x.name, open: x.open })),
        closedThisWeek: p.closedThisWeek,
      }
    })
  const completed = list
    .filter((p) => p.gtdGroup === 'done' && within(p.completedAt, w))
    .map((p) => p.label)
    .sort((a, b) => a.localeCompare(b))
  return { main, completed }
}

type ChatMessage = { authorName: string; body: string; createdAt: string; deleted: boolean; voiceSummary?: string | null }

/** The conversations with the most unread first, then channels; what was written in the window. */
async function chats(d: FactsDeps, member: RecapMember, w: FactsWindow, conversations: Conversation[]): Promise<RecapFacts['chats']> {
  const picked = [...conversations]
    .sort((a, b) => (b.unread ?? 0) - (a.unread ?? 0) || Number(b.kind === 'channel') - Number(a.kind === 'channel') || a.title.localeCompare(b.title))
    .filter((c) => (c.unread ?? 0) > 0 || c.kind === 'channel')
    .slice(0, MAX_CHATS)
  const read = await Promise.all(
    picked.map(async (c) => {
      const page = await d.read<{ messages: ChatMessage[] }>(member, 'messages.read', { conversation_id: c.id, limit: CHAT_READ })
      const messages = page.messages
        .filter((m) => !m.deleted && within(m.createdAt, w))
        .slice(-MESSAGES_PER_CHAT)
        .map((m) => ({ author: m.authorName, text: clip((m.voiceSummary ?? m.body).trim(), MESSAGE_CHARS) }))
        .filter((m) => m.text !== '')
      return { title: c.title, messages }
    }),
  )
  return read.filter((c) => c.messages.length > 0)
}

async function messages(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<Pick<RecapFacts, 'messages' | 'chats'>> {
  const { conversations } = await d.read<{ conversations: Conversation[] }>(member, 'messages.list_channels', {})
  return { messages: unreadOf(conversations), chats: await chats(d, member, w, conversations) }
}

function unreadOf(conversations: Conversation[]): RecapFacts['messages'] {
  const unread = conversations.filter((c) => (c.unread ?? 0) > 0)
  return {
    unread: unread.reduce((n, c) => n + (c.unread ?? 0), 0),
    conversations: unread
      .map((c) => ({ title: c.title, unread: c.unread ?? 0 }))
      .sort((a, b) => b.unread - a.unread || a.title.localeCompare(b.title))
      .slice(0, MAX_ITEMS),
  }
}

type Call = { id: string; title: string; state: string; endedAt: string | null }

/** A call's shared recap in the recap is at most this long. */
const CALL_RECAP_CHARS = 800

async function calls(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts['calls']> {
  // For a person calls.list carries `summaries`: per ended call they may read, its shared recap or null.
  const { calls: list, summaries } = await d.read<{ calls: Call[]; summaries?: Record<string, string | null> }>(member, 'calls.list', { limit: 50 })
  const ended = list
    .filter((c) => c.state === 'ended' && within(c.endedAt, w))
    .map((c) => {
      const recap = summaries?.[c.id] ?? null
      return { title: c.title, endedAt: c.endedAt as string, recap: recap === null ? null : clip(recap.trim(), CALL_RECAP_CHARS) }
    })
    .sort((a, b) => a.endedAt.localeCompare(b.endedAt))
  return { ended: ended.slice(0, MAX_ITEMS) }
}

type Task = {
  title: string
  status: 'open' | 'done'
  createdAt: string
  completedAt: string | null
  assigner: { name: string }
  assignee: { name: string }
}

async function tasks(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts['tasks']> {
  const { assignedToMe, assignedByMe } = await d.read<{ assignedToMe: Task[]; assignedByMe: Task[] }>(member, 'tasks.list', {})
  return {
    givenToYou: assignedToMe
      .filter((t) => within(t.createdAt, w))
      .map((t) => ({ title: t.title, by: t.assigner.name }))
      .slice(0, MAX_ITEMS),
    doneForYou: assignedByMe
      .filter((t) => t.status === 'done' && within(t.completedAt, w))
      .map((t) => ({ title: t.title, by: t.assignee.name }))
      .slice(0, MAX_ITEMS),
    openForYou: assignedToMe.filter((t) => t.status === 'open').length,
  }
}

type DriveItem = { type: 'file' | 'folder'; id: string; name: string; updatedAt: string | Date; trashedAt: string | null }

async function drive(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts['drive']> {
  const [mine, shared] = await Promise.all([
    d.read<{ items: DriveItem[] }>(member, 'drive.list', {}),
    d.read<{ items: DriveItem[] }>(member, 'drive.shared_with_me', {}),
  ])
  const byId = new Map<string, DriveItem>()
  for (const i of [...mine.items, ...shared.items])
    if (i.type === 'file' && i.trashedAt === null && within(i.updatedAt, w)) byId.set(i.id, i)
  const names = [...byId.values()].map((i) => i.name).sort((a, b) => a.localeCompare(b))
  const toRead = [...byId.values()]
    .filter((i) => TEXT_FORMATS.has(i.name.split('.').pop()?.toLowerCase() ?? ''))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, MAX_FILE_READS)
  const contents = await Promise.all(
    toRead.map(async (i) => {
      try {
        const { content } = await d.read<{ content: string }>(member, 'drive.read', { file_id: i.id })
        return { name: i.name, excerpt: clip(content.trim(), EXCERPT_CHARS) }
      } catch (err) {
        // One file Drive cannot give as text (too large, a format it cannot read yet) is named as such
        // in the facts, not dropped and not the whole recap's failure.
        const why = err instanceof Error ? err.message : String(err)
        console.error(`[recap] drive.read ${i.id} for the recap: ${why}`)
        return { name: i.name, excerpt: null, unreadable: why }
      }
    }),
  )
  return { changed: names.length, names: names.slice(0, MAX_ITEMS), contents }
}

type Coworker = { id: string; name: string }
type Run = { status: string; endedAt: string | null }

async function coworkers(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts['coworkers']> {
  const { coworkers: list } = await d.read<{ coworkers: Coworker[] }>(member, 'coworkers.list', {})
  const work = await Promise.all(
    list.slice(0, MAX_COWORKERS).map(async (c) => {
      const { runs } = await d.read<{ runs: Run[] }>(member, 'coworkers.runs', { user_id: c.id, limit: RUNS_PER_COWORKER })
      return { name: c.name, runs: runs.filter((r) => r.status === 'done' && within(r.endedAt, w)).length }
    }),
  )
  return { work: work.filter((x) => x.runs > 0) }
}

/** calendar.list's entry; a colleague's event (read-only in the calendar) has `event: null` and is not the person's day. */
type Occurrence = { title: string; start: string; allDay: boolean; event?: unknown }

async function today(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts['today']> {
  const range = dayRange(w.day, w.timeZone)
  const { occurrences } = await d.read<{ occurrences: Occurrence[] }>(member, 'calendar.list', {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
  })
  return {
    events: occurrences
      .filter((o) => o.event !== null)
      .map((o) => ({ title: o.title, start: o.allDay ? '' : localTime(new Date(o.start), w.timeZone), allDay: o.allDay }))
      .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start))
      .slice(0, MAX_ITEMS),
  }
}

async function when<T>(d: FactsDeps, moduleId: string, read: () => Promise<T>): Promise<T | null> {
  return (await d.active(moduleId)) ? read() : null
}

export async function gatherFacts(d: FactsDeps, member: RecapMember, w: FactsWindow): Promise<RecapFacts> {
  const [p, m, c, t, f, k, today_] = await Promise.all([
    when(d, 'memory', () => projects(d, member, w)),
    when(d, 'messages', () => messages(d, member, w)),
    when(d, 'calls', () => calls(d, member, w)),
    // Tasks are Memory's (src/lib/core-modules/memory/task-tools.ts).
    when(d, 'memory', () => tasks(d, member, w)),
    when(d, 'drive', () => drive(d, member, w)),
    when(d, 'coworkers', () => coworkers(d, member, w)),
    when(d, 'calendar', () => today(d, member, w)),
  ])
  return {
    window: { from: w.from.toISOString(), to: w.to.toISOString() },
    projects: p,
    messages: m?.messages ?? null,
    chats: m?.chats ?? null,
    calls: c,
    tasks: t,
    drive: f,
    coworkers: k,
    today: today_,
  }
}

/**
 * Whether anything happened in the window. The projects' standing, open tasks and today's
 * calendar are context for a recap, not news: alone they send nothing.
 */
export function hasActivity(f: RecapFacts): boolean {
  return (
    (f.projects?.completed.length ?? 0) > 0 ||
    (f.chats?.length ?? 0) > 0 ||
    (f.messages?.unread ?? 0) > 0 ||
    (f.calls?.ended.length ?? 0) > 0 ||
    (f.tasks?.givenToYou.length ?? 0) > 0 ||
    (f.tasks?.doneForYou.length ?? 0) > 0 ||
    (f.drive?.changed ?? 0) > 0 ||
    (f.coworkers?.work.length ?? 0) > 0
  )
}
