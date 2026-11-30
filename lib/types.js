// @ts-check
'use strict';
// The shapes the office passes around, for the files that are type-checked (`npm run typecheck`). Only the fields
// those files read are listed; a job and an agent carry more. A file opts in with `// @ts-check` on its first line
// and names these with `import('./types').Job`.

/**
 * One entry of a job's thread.
 * @typedef {object} ThreadEntry
 * @property {string} kind  'user', 'answer', 'question', 'reply', 'plan', 'plandecision', 'verify', 'system', …
 * @property {number} t  when, in ms
 * @property {string} [from]
 * @property {string} [text]
 * @property {boolean} [ok]  on 'verify': whether the checks passed
 * @property {string} [decision]  on 'plandecision'
 */

/**
 * A plan a lead proposed on a job.
 * @typedef {object} Plan
 * @property {string} from  the lead's id
 * @property {string} status  'pending', 'approved', 'changed' or 'rejected'
 * @property {number} estimateUsd
 * @property {number} [expectedUsd]  the estimate times what past plans turned out to cost
 * @property {{ ratio: number, n: number, lead: boolean }} [calibration]
 * @property {number} [costAtDecision]  what the job had spent when the plan was decided
 */

/**
 * A job (a ticket).
 * @typedef {object} Job
 * @property {string} id
 * @property {number} n  the number the user sees (#12)
 * @property {string} title
 * @property {string} status  'open', 'paused', 'scheduled', 'done', 'failed', 'stopped' or 'interrupted'
 * @property {number} createdAt
 * @property {number} [closedAt]
 * @property {number} [updatedAt]
 * @property {number} [costUsd]
 * @property {string} [text]
 * @property {string} [answer]
 * @property {string} [project]
 * @property {string} [direct]
 * @property {string[]} [assignees]
 * @property {ThreadEntry[]} [thread]
 * @property {Plan} [plan]
 * @property {{ path: string, revertedAt?: number }[]} [changes]
 * @property {{ status: string, repo?: string, files?: string[] }} [workspace]
 * @property {{ sha: string, at: number, branch: string, files: number, subject: string }} [commit]
 * @property {boolean} [archived]
 * @property {any} [waiting]
 * @property {boolean} [overBudget]
 * @property {{ status: string }[]} [commands]
 * @property {{ status: string }[]} [access]
 */

/**
 * An agent: a lead (resident) or a specialist.
 * @typedef {object} Agent
 * @property {string} id
 * @property {string} persona
 * @property {string} [status]
 * @property {boolean} [resident]
 * @property {{ ticketId: string }} [current]
 * @property {string} [ticketId]
 * @property {string} [progress]
 * @property {string} [twinOf]
 */

module.exports = {};
