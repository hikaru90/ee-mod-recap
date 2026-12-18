import type { OfficialModuleManifest } from 'eigen-sdk/official'
import { RECAP_MODULE_ID, RECAP_TOOL_NAMES } from './types'

/**
 * The daily recap (wish b91e73fa): needs no other module (it used to need the chat gateway, which
 * most servers do not run, so it could never be switched on). Seeded on once like the other system
 * plugins; Settings → Plugins switches it off for the company, recap.settings_set for one member.
 */
export const recapManifest: OfficialModuleManifest = {
  id: RECAP_MODULE_ID,
  name: 'Recap',
  version: '0.1.0',
  description: 'Each morning, where things stand: your main projects, what is being worked on, and the latest from chats, calls and files. In the bell and as a push.',
  tools: [...RECAP_TOOL_NAMES],
  system: true,
  permissions: { roles: ['admin', 'member'] },
}
