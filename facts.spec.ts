import type { RecapMember } from './types'
import { describe, expect, it } from 'vitest'
import { gatherFacts, hasActivity } from './facts'

const ANNA: RecapMember = { id: 'u-anna', name: 'Anna', roles: ['member'] }
const FROM = new Date('2026-12-02T07:00:00Z')
const TO = new Date('2026-12-03T07:00:00Z')

/** Canned registry reads, by tool name; records every call (tool, input, as whom). */
function reads(answers: Record<string, unknown | ((input: Record<string, unknown>) => unknown)>) {
  const calls: Array<{ tool: string; input: unknown; as: string }> = []
  const read = async <T,>(member: RecapMember, tool: string, input: unknown): Promise<T> => {
    calls.push({ tool, input, as: member.id })
    const a = answers[tool]
    if (a === undefined) throw new Error(`unexpected read ${tool}`)
    return (typeof a === 'function' ? (a as (i: Record<string, unknown>) => unknown)(input as Record<string, unknown>) : a) as T
  }
  return { read, calls }
}

const allOn = async () => true

const project = (over: Record<string, unknown>) => ({
  owner: { id: 'u-anna', name: 'Anna' },
  roadmap: false,
  focusRank: null,
  deadline: null,
  milestones: [],
  people: [],
  nextAction: null,
  closedThisWeek: 0,
  completedAt: null,
  gtdGroup: 'active',
  ...over,
})

const FULL = {
  'memory.company_projects': {
    projects: [
      project({ label: 'Busy side project', closedThisWeek: 4 }),
      project({
        label: 'Website relaunch',
        focusRank: 1,
        deadline: '2026-12-20',
        milestones: [{ label: 'Copy', date: '2026-12-01', done: true }, { label: 'Go live', date: '2026-12-20', done: false }],
        people: [{ id: 'u-ben', name: 'Ben', open: 2, doneRecent: 1 }, { id: 'u-cleo', name: 'Cleo', open: 0, doneRecent: 2 }],
        nextAction: { title: 'Review copy', responsibleId: 'u-ben' },
        closedThisWeek: 3,
        gtdGroup: 'waiting',
      }),
      project({ label: 'Roadmap', roadmap: true, gtdGroup: 'stalled' }),
      project({ label: 'Someday idea', gtdGroup: 'someday' }),
      project({ label: 'Offer template', gtdGroup: 'done', completedAt: '2026-12-02T16:00:00Z' }),
      project({ label: 'Old done', gtdGroup: 'done', completedAt: '2026-11-25T16:00:00Z' }),
    ],
  },
  'messages.list_channels': {
    conversations: [
      { id: 'c1', kind: 'channel', title: '#general', unread: 3 },
      { id: 'c2', kind: 'dm', title: 'Ben', unread: 0 },
      { id: 'c3', kind: 'channel', title: '#sales', unread: 1 },
      { id: 'c4', kind: 'channel', title: '#random', unread: 0 },
    ],
  },
  'messages.read': (input: Record<string, unknown>) =>
    input.conversation_id === 'c1'
      ? {
          messages: [
            { authorName: 'Ben', body: 'Last week', createdAt: '2026-11-30T10:00:00Z', deleted: false },
            { authorName: 'Ben', body: 'Landing page copy is ready for review', createdAt: '2026-12-02T10:00:00Z', deleted: false },
            { authorName: 'Cleo', body: 'gone', createdAt: '2026-12-02T10:05:00Z', deleted: true },
            { authorName: 'Cleo', body: 'long voice transcript', voiceSummary: 'Cleo asks about the launch date', createdAt: '2026-12-02T11:00:00Z', deleted: false },
          ],
        }
      : { messages: [] },
  'calls.list': {
    calls: [
      { id: 'k1', title: 'Weekly', state: 'ended', endedAt: '2026-12-02T15:00:00Z' },
      { id: 'k2', title: 'Old call', state: 'ended', endedAt: '2026-11-30T15:00:00Z' },
      { id: 'k3', title: 'Live', state: 'active', endedAt: null },
    ],
    summaries: { k1: 'Agreed to go live on 20 December.', k2: 'Old.' },
  },
  'tasks.list': {
    assignedToMe: [
      { title: 'Send offer', status: 'open', createdAt: '2026-12-02T09:00:00Z', completedAt: null, assigner: { name: 'Ben' }, assignee: { name: 'Anna' } },
      { title: 'Older task', status: 'open', createdAt: '2026-11-20T09:00:00Z', completedAt: null, assigner: { name: 'Ben' }, assignee: { name: 'Anna' } },
      { title: 'Done long ago', status: 'done', createdAt: '2026-11-01T09:00:00Z', completedAt: '2026-11-02T09:00:00Z', assigner: { name: 'Ben' }, assignee: { name: 'Anna' } },
    ],
    assignedByMe: [
      { title: 'Fix invoice', status: 'done', createdAt: '2026-11-28T09:00:00Z', completedAt: '2026-12-02T18:00:00Z', assigner: { name: 'Anna' }, assignee: { name: 'Cleo' } },
      { title: 'Still open', status: 'open', createdAt: '2026-11-28T09:00:00Z', completedAt: null, assigner: { name: 'Anna' }, assignee: { name: 'Cleo' } },
    ],
  },
  'drive.list': {
    items: [
      { type: 'file', id: 'f1', name: 'Plan.docx', updatedAt: '2026-12-02T10:00:00Z', trashedAt: null },
      { type: 'folder', id: 'd1', name: 'Folder', updatedAt: '2026-12-02T10:00:00Z', trashedAt: null },
      { type: 'file', id: 'f2', name: 'Old.pdf', updatedAt: '2026-11-01T10:00:00Z', trashedAt: null },
      { type: 'file', id: 'f3', name: 'Gone.pdf', updatedAt: '2026-12-02T11:00:00Z', trashedAt: '2026-12-02T12:00:00Z' },
    ],
  },
  'drive.shared_with_me': {
    items: [
      { type: 'file', id: 'f1', name: 'Plan.docx', updatedAt: '2026-12-02T10:00:00Z', trashedAt: null },
      { type: 'file', id: 'f4', name: 'Budget.xlsx', updatedAt: '2026-12-02T20:00:00Z', trashedAt: null },
    ],
  },
  'drive.read': (input: Record<string, unknown>) => {
    if (input.file_id === 'f1') throw new Error('“Plan.docx” is too large to read')
    throw new Error(`unexpected drive.read ${String(input.file_id)}`)
  },
  'coworkers.list': { coworkers: [{ id: 'w1', name: 'Scout', enabled: true }, { id: 'w2', name: 'Idle', enabled: true }] },
  'coworkers.runs': (input: Record<string, unknown>) =>
    input.user_id === 'w1'
      ? {
          runs: [
            { id: 'r1', status: 'done', endedAt: '2026-12-02T12:00:00Z' },
            { id: 'r2', status: 'done', endedAt: '2026-12-02T13:00:00Z' },
            { id: 'r3', status: 'failed', endedAt: '2026-12-02T14:00:00Z' },
            { id: 'r4', status: 'done', endedAt: '2026-11-01T12:00:00Z' },
          ],
        }
      : { runs: [] },
  'calendar.list': {
    occurrences: [
      { title: 'Standup', start: '2026-12-03T08:30:00Z', end: '2026-12-03T08:45:00Z', allDay: false },
      { title: 'Holiday', start: '2026-12-03T00:00:00Z', end: '2026-12-04T00:00:00Z', allDay: true },
    ],
  },
}

describe('gatherFacts', () => {
  it('picks the observations of the window from the member’s own reads, by code', async () => {
    const { read, calls } = reads(FULL)
    const facts = await gatherFacts({ read, active: allOn }, ANNA, { from: FROM, to: TO, timeZone: 'Europe/Berlin', day: '2026-12-03' })
    expect(facts).toEqual({
      window: { from: FROM.toISOString(), to: TO.toISOString() },
      projects: {
        // The Roadmap first, then the focus order, then where work closed; someday and done are not main.
        main: [
          { label: 'Roadmap', state: 'stalled', roadmap: true, focus: false, deadline: null, nextMilestone: null, nextAction: null, workingOn: [], closedThisWeek: 0 },
          {
            label: 'Website relaunch',
            state: 'waiting',
            roadmap: false,
            focus: true,
            deadline: '2026-12-20',
            nextMilestone: { label: 'Go live', date: '2026-12-20' },
            nextAction: { title: 'Review copy', with: 'Ben' },
            workingOn: [{ name: 'Ben', open: 2 }],
            closedThisWeek: 3,
          },
          { label: 'Busy side project', state: 'active', roadmap: false, focus: false, deadline: null, nextMilestone: null, nextAction: null, workingOn: [], closedThisWeek: 4 },
        ],
        completed: ['Offer template'],
      },
      messages: { unread: 4, conversations: [{ title: '#general', unread: 3 }, { title: '#sales', unread: 1 }] },
      chats: [
        {
          title: '#general',
          messages: [
            { author: 'Ben', text: 'Landing page copy is ready for review' },
            { author: 'Cleo', text: 'Cleo asks about the launch date' },
          ],
        },
      ],
      calls: { ended: [{ title: 'Weekly', endedAt: '2026-12-02T15:00:00Z', recap: 'Agreed to go live on 20 December.' }] },
      tasks: {
        givenToYou: [{ title: 'Send offer', by: 'Ben' }],
        doneForYou: [{ title: 'Fix invoice', by: 'Cleo' }],
        openForYou: 2,
      },
      // Only formats Drive reads as text are read; one it cannot read is named so, not dropped.
      drive: {
        changed: 2,
        names: ['Budget.xlsx', 'Plan.docx'],
        contents: [{ name: 'Plan.docx', excerpt: null, unreadable: '“Plan.docx” is too large to read' }],
      },
      coworkers: { work: [{ name: 'Scout', runs: 2 }] },
      today: {
        events: [
          { title: 'Holiday', start: '', allDay: true },
          { title: 'Standup', start: '09:30', allDay: false },
        ],
      },
    })
    // Every read runs as the member; the calendar is asked for their local day.
    expect(new Set(calls.map((c) => c.as))).toEqual(new Set(['u-anna']))
    expect(calls.find((c) => c.tool === 'calendar.list')?.input).toEqual({
      from: '2026-12-02T23:00:00.000Z',
      to: '2026-12-03T23:00:00.000Z',
    })
  })

  it('reads nothing from a switched-off module: its section is null', async () => {
    const { read, calls } = reads(FULL)
    const facts = await gatherFacts({ read, active: async (id) => id === 'messages' }, ANNA, { from: FROM, to: TO, timeZone: 'Europe/Berlin', day: '2026-12-03' })
    expect(facts.projects).toBeNull()
    expect(facts.calls).toBeNull()
    expect(facts.tasks).toBeNull()
    expect(facts.drive).toBeNull()
    expect(facts.coworkers).toBeNull()
    expect(facts.today).toBeNull()
    // Messages: the unread counts, then the conversations with unread first, then channels.
    expect(calls.map((c) => c.tool)).toEqual(['messages.list_channels', 'messages.read', 'messages.read', 'messages.read'])
    expect(calls.filter((c) => c.tool === 'messages.read').map((c) => (c.input as { conversation_id: string }).conversation_id)).toEqual(['c1', 'c3', 'c4'])
  })

  it('a failing read fails the recap (never a silently thinner one)', async () => {
    const { read } = reads({ ...FULL, 'calls.list': () => { throw new Error('calls down') } })
    await expect(gatherFacts({ read, active: allOn }, ANNA, { from: FROM, to: TO, timeZone: 'Europe/Berlin', day: '2026-12-03' })).rejects.toThrow('calls down')
  })
})

describe('hasActivity', () => {
  const empty = {
    window: { from: FROM.toISOString(), to: TO.toISOString() },
    projects: {
      main: [{ label: 'Website relaunch', state: 'active' as const, roadmap: false, focus: true, deadline: null, nextMilestone: null, nextAction: null, workingOn: [], closedThisWeek: 2 }],
      completed: [],
    },
    chats: [],
    messages: { unread: 0, conversations: [] },
    calls: { ended: [] },
    tasks: { givenToYou: [], doneForYou: [], openForYou: 3 },
    drive: { changed: 0, names: [], contents: [] },
    coworkers: { work: [] },
    today: { events: [{ title: 'Standup', start: '09:30', allDay: false }] },
  }
  it('nothing happened: the projects’ standing, open tasks and today’s calendar alone are no news', () => {
    expect(hasActivity(empty)).toBe(false)
  })
  it('any observation in the window is news', () => {
    expect(hasActivity({ ...empty, messages: { unread: 1, conversations: [{ title: '#general', unread: 1 }] } })).toBe(true)
    expect(hasActivity({ ...empty, drive: { changed: 1, names: ['a'], contents: [] } })).toBe(true)
    expect(hasActivity({ ...empty, chats: [{ title: '#general', messages: [{ author: 'Ben', text: 'hi' }] }] })).toBe(true)
    expect(hasActivity({ ...empty, projects: { main: [], completed: ['Offer template'] } })).toBe(true)
    expect(hasActivity({ ...empty, tasks: { givenToYou: [], doneForYou: [{ title: 'x', by: 'Cleo' }], openForYou: 0 } })).toBe(true)
  })
})
