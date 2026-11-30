# Agents and jobs

Who works here, how jobs flow, plans, terminal commands, skills, libraries.

[← Back to the README](../README.md)

## Who works here

| Resident | Role | Room |
|---|---|---|
| **Dispatcher** | Reads every ticket and hands it to the lead who owns it; never does the work | Front Desk |
| **(work lead)** | Your day-job lead — everything in your work repository (configured locally in `roster.json`) | Work team |
| **Renko** | Personal Projects Lead — ~/Personal/Projects, this office, research, everything outside work | Personal Projects |

Residents are **always alive**: each is one long-running `claude` process that keeps its memory
across tickets, has an inbox, and restarts itself (resuming the same session) if it dies.
"Reset session" on their character sheet starts a new conversation (their memory file stays).

Leads decide per ticket whether to work alone or hire **sub-agents** — roster specialists
(analysts, implementer, reviewers, researcher) or a **custom** specialist they invent on the spot.
Staff appear under their lead in the process tree and move under whoever starts them while they work.

**Lessons from jobs that went wrong** (`lib/lessons.js`). When a job fails, you rate it 👎, you follow up within two
hours (rework) or you undo its changes, each lead on it (never the dispatcher) is asked once per reason to write one line with
`add_lesson`: what to do differently next time. Lessons are kept apart from the free-form memory, at most 8 per agent
(the oldest drops off, a repeat replaces the old one), each under 220 characters, and shown at the start of every
session. The Memory app lists them above the memory, with **Remove** on each.

**You review lessons first** (on by default; Preferences → Agents & teams → *Review lessons before agents use them*).
A new lesson waits as a draft on Today (and in that agent's Memory page) until you **Keep** it, **Edit** it and keep
your wording, or **Drop** it. Only kept lessons reach the agents' prompts, so a wrong conclusion from a bad day doesn't
steer every later job. With review off, lessons apply straight away as before. Each draft shows **why the agent wants
it**: the agent must send `reasoning` with the lesson (what it did on that job and why the line would have prevented
it), and the office adds what made it ask (failed, 👎, rework or undone). Neither goes into the prompts; they are there so
you can judge whether the agent drew the right conclusion.

**Standing instructions** (`setStanding` in `lib/prompts.js`). Things you tell a lead once and want on every job, such
as "when you fix a bug, end with a short brief on why you chose this fix and a one-line commit message in the style of
the recent commits". Open the lead in Processes, write it in the box and press **Keep as instruction**; the
*Instructions* tab lists them with ✕ to remove one. They go into the lead's system prompt under *The user's standing
instructions to you* (above its memory, and winning over it), and a lead whose session is already running gets the
new list on its next message. Unlike feedback they are never used up; a second desk follows its lead's. At most 20 per
lead. The API is `GET/POST /api/agents/<id>/standing` and `DELETE /api/agents/<id>/standing/<entryId>`.

**Who stays on the team** (`lib/on-call.js`). Only generally useful people are permanent:

- **Roster roles** (the researcher, the analysts and reviewers defined in the roster) join the team for good.
- **A custom specialist is on call for the project it was hired for.** The project is the folder the job is about, or
  the job's configured project. Leads reuse them whenever that project is worked on again. Otherwise they are off:
  hidden in Processes (tick **on call** to see them), listed apart in the lead's `staff`, and drawn next to their project
  in the Brain map, not in the team's lobe. Their memory and track record are kept.
- **Used on a second project, an on-call specialist joins the team**: they have proven generally useful.
- **The lead can decide when hiring.** `delegate` takes `stay: "team"` or `stay: "project"`.
- **New instructions replace the old.** Rehiring a custom specialist by name with different `instructions` updates them
  (shown as "new instructions" in the job thread and on the teammate's record).
- **You can switch it** in Processes: select the teammate, then **Keep on the team** or **Project only**.

Staff hired before this rule existed were sorted once at start-up: custom specialists used on fewer than two projects
went on call for their project.

**Keeping the list short.** Checked at start-up and every hour:

- **Parallel duplicates merge.** A lead may hire several of the same specialist at once (four QA testers, say) because
  they finish a job faster working side by side. Once that job is closed, the one with the best record stays on call and
  the others retire.
- **Unused specialists retire**: on call with no project and unused for 30 days, or with a project and unused for 90.
- **Retiring is reversible.** Retired staff disappear from the lists, the lead's `staff` and the Brain map, and their
  memory moves to `data/memory/archive/` (the Memory app still shows it). They come back with their memory when a lead
  names them with `who`, or when you select them in Processes (tick **on call**) and press **Bring back**.

## How a ticket flows

1. You send a ticket. If you picked a project in the dropdown it goes **straight to that project's lead**;
   with "Let the manager decide" it lands in the dispatcher's inbox and the dispatcher `assign`s it to the right lead (or several).
2. The lead works it, hiring sub-agents with `delegate` if they want.
3. **The lead answers you directly** on the ticket. The dispatcher never rewrites answers.
4. Reply on the ticket to follow up; it goes to the lead who owns it. Or message a lead directly from their sheet.

## Second desks (twins)

A lead works one message at a time, so a new job used to wait while the lead was busy with a long one. Now, when a
lead is busy and a job for **another** ticket arrives, a **second desk** of that lead (shown as "Renko ·2") takes it:
same role, instructions, tools and memory, its own fresh session. It owns that ticket end to end — answer, plans,
questions, commands — and follow-ups on it go to the twin while it is alive.

- Follow-ups on the lead's **current** ticket still wait for the lead; mail and library tidying stay with the lead.
- The memory is the lead's and **read-only** for a twin; lessons a twin sends with `add_lesson` go to the lead.
- A twin **retires** after `twinIdleMinutes` (default 20) idle. Later follow-ups on its tickets go back to the lead,
  who gets the earlier answer as context. A restart retires every twin too. While its process stops it shows as
  **retiring…**, then **retired** with when and why (hover the activity); it stays in Processes for three minutes so you
  see it go, then leaves the tree.
- At most `leadTwins` twins per lead (default 1, up to 3; 0 turns the feature off and jobs queue as before), set in
  Preferences. The dispatcher is never twinned.
- A restart retires twins; anything they had queued or were working on goes back to the lead.
- While a job waits in someone's inbox, the window shows what it is queued behind and its place in line.

## Models, effort and budgets

- Leads run on Opus 5.5 (`defaults.residentModel`) at **high** effort by default (`residentEffort`).
  Each ticket can set the lead's effort: the "effort" box next to the project picker, else the project's
  `leadEffort` in `projects.json` (e.g. xhigh for a big work repository), else the dispatcher's choice when it routes the ticket.
  A lead switches effort by restarting its process on the same session, so it keeps its memory.
- The dispatcher only routes, so it runs on Haiku at low effort with a fresh session every ticket
  (`roles.manager.model`/`effort`, `defaults.rootFreshEvery`). Picking a project skips the dispatcher entirely; the
  ticket box remembers your last project.
- **Sub-agents' model and effort are chosen by an expected-value model** (`scripts/choose-model.js`), not by the
  leads. For each task it:
  1. rates the difficulty (easy / medium / hard) from the role's usual setting and words in the brief;
  2. estimates each option's chance of success (haiku/low … opus/xhigh) from a starting guess updated with this
     office's track record for that role (done or not, and 👎 ratings);
  3. estimates the cost from what that role really cost on that model;
  4. picks the highest **EV = chance × value − cost − (1 − chance) × (retry + damage of a wrong result)**.
  The value of a good result is `defaults.taskValueUsd` (easy $1, medium $4, hard $12). When a usage limit is above
  70%, costs weigh more. The choice and its numbers appear in the job thread (hover the model in the job's process
  tree) and go back to the lead with the results. A lead can override only with `pin_model` and a stated reason, and
  never above its own model. Try it: `node scripts/choose-model.js researcher "compare three note-taking apps"`
  (or `choose-model …` in the Terminal app).
- Every ticket shows its cost. (Claude reports a running session total on each turn; the office
  records only the difference, so a lead's long session isn't counted again on every ticket.) Jobs have no dollar budget by default
  (`defaults.ticketBudgetUsd: null`): on a Claude plan the 5-hour and weekly limits are what count (see Usage limits). Set
  it to a number to bring a per-job budget back: at it, new sub-agents pause and the job asks you to raise it (+$5 / +$10)
  or stop.

## Working with tickets

- **Attach files**: 📎, drag them into the ticket box or paste a screenshot. Agents get read access to them
  (`data/uploads/`), and images are shown to them. Follow-ups can carry files too.
- **Questions to you**: a lead can call `ask_user` when the answer changes what it would do. The ticket shows
  "needs your answer" with clickable options; your next reply on the ticket answers it. When the agent gives no
  options, the office suggests some from the question's wording (`lib/suggest-answers.js`, exact and free): *Yes / No*
  for a yes/no question, the items of a short list in the question, or the choices in "Which one: A, B or C?". They are
  marked *Suggested*; nothing is suggested when the wording is unclear. Keys 1–5 pick one on the open job, and the
  same buttons appear on Today and in Telegram.
- **Changes tab**: every file an agent edits with Edit/Write/MultiEdit is saved before its first edit on that ticket.
  The tab shows the diff per file, with **Undo** (per file or all), which restores the saved copy. It never
  touches git. Agents are told not to edit with sed or shell redirection, because those edits can't be tracked.
- **Timeline tab**: who worked when and what each stretch cost.
- **Rate the answer** 👍/👎 with a note: it goes to the lead as feedback for their next ticket.
- **Search**: the box above the list filters tickets. Agents use `search_tickets` to check earlier work
  (including your ratings) before starting.
- **Start after the 5-hour limit resets**: the ticket waits as *scheduled* and starts a minute after the reset
  (or press **Start now**).
- **Archive** closed tickets to hide them; "Show archived" brings them back.

## Plans, pausing and reviews

- **Plan approval**: before big work (two or more teammates at once, any opus teammate, or more than
  `defaults.planOverUsd`), a lead must `propose_plan`: steps, who does what on which model, and a cost estimate.
  The ticket shows the plan with **Approve** (optionally with changes typed in) and **Reject**. Approving raises the
  budget to 1.3× the estimate if needed. The office refuses a big delegation until the plan is approved
  (`defaults.planApproval: false` turns this off).
- **Acceptance criteria**: every plan lists what "done" means (`done_when`, up to 12). Before answering, the lead calls
  `report_evidence` for each: met or not, with the evidence. A lead that answers without it is sent back once. The job
  shows each criterion with its evidence, and the reviewer judges them, even when the job's checks pass (*Review jobs
  without checks* set to *Never* turns that review off). Jobs small enough to need no plan have no criteria.
- **Deeper**: a button on the New job and job composers. One model call (Opus, or the provider set for *Deeper rewrite*)
  rewrites your draft as a deeper version of the same task and ends it with a *Done when* list. The rewrite replaces the
  draft for you to edit or undo; nothing runs until you send it.
- **Pause / Resume** a ticket in progress: the lead and its teammates stop immediately (teammates' unfinished work is
  dropped and redone after resuming; the lead keeps its own conversation). Paused work doesn't count against anyone's
  track record.
- **Weekly review**: every Monday from 09:00 (`reviewDay`, `reviewHour`) each team with tickets that week gets a
  report as a ticket, written by `weekly-report` (free). Only when it flags a problem does the lead look into it,
  update its library, memory and teammates, and add what it changed. "Weekly review" on a lead's sheet runs it now.
- **Fresh sessions**: a lead's conversation is re-read on every turn, so it gets more expensive as it grows. At 150k
  tokens or 7 days (`refreshContextTokens`, `refreshDays`) the lead writes what matters into its memory and starts a
  fresh session. "Fresh session" on its sheet does it now; "Reset" restarts without saving.

## Terminal commands

Agents that can edit files (leads and implementers) have `run_command`: a real shell command (`bash -lc`) in a folder
inside your home, for builds, tests, installs and running programs their Bash allow-list doesn't cover. Preferences → Agents
& teams sets it to **Off**, **Ask me first** (default) or **Allow** (`defaults.terminalCommands`). Each command shows in the
job as a card with its folder, reason, live output, exit code and a Stop button. While it waits for you, the job says
"needs you" and offers **Run**, **Run all on this job** and **Don't run**. Commands also stream into the Terminal app. The
`alwaysDisallowed` list (commit, push, sudo, upgrades, `rm -rf`…) is checked anywhere in the command line, including
inside quotes, and pausing or stopping a job stops its commands. In "Ask me first" mode, a command that already succeeded in the
same folder runs without asking (the card says so); `defaults.autoRunKnownCommands: false` makes every command ask.

## Where agents may edit, and secrets

On a job about a project, agents edit only inside that project, their team library and scratch folders (`~/…_test`, `/tmp`).
An edit elsewhere is blocked with a pointer to `request_edit_access`, which shows you the folder and the reason with **Allow on
this job** or **Don't allow**. Jobs with no project are not limited; `defaults.editScope: "home"` (Preferences → Agents & teams)
turns the limit off. Handoffs, skills, team notes and memories that look like they contain a key, token, private key or
password are refused, with a note to refer to where the secret is kept instead.

**Separate workspaces** (`lib/workspaces.js`, Preferences → Agents & teams → Checks, isolation and recovery). A job on a
git project can work in its own git worktree (under `data/worktrees/`), by default only when another open job is on
the same project (or always, or never; New job can ask for one). The worktree starts from the project as it is now,
uncommitted and untracked files included, detached so no branch is made. The job's agents edit only there (the hook
refuses the original folder and names the same file in the copy), and its checks run there. When the job ends, its
thread shows the changed files and the diff with **Apply to the project** (`git apply`; if the project moved on, a
3-way merge that leaves conflict markers) or **Discard**. Nothing is committed either way.

**Access and limits** (Preferences → Agents & teams):
- *Web access* off removes WebSearch and WebFetch from every agent, and terminal commands that reach the network (curl,
  git pull, npm install, pip install, ssh…) always ask first, whatever the command mode.
- *Folders agents may always edit*, on top of the job's project.
- *Commands that never run* and *Commands that run without asking*: your own prefixes (`*` matches anything), on top of
  the built-in block list.
- *Daily spending limit*: once today's spend reaches it, new jobs wait for tomorrow (Start now runs one anyway).
- Stopping a job or restarting an agent stops its whole process group (builds, test runners, servers it started):
  SIGTERM, then SIGKILL five seconds later for anything still alive (`lib/kill-group.js`).

## Checks before done

A lead saying "done" doesn't close a job by itself (`lib/verify.js`). A project's checks (Teams & roles → Projects,
`verify` in `projects.json`, e.g. `npm test ;; npm run lint`) or ones given with the job (New job → Checks and
workspace) are named in the lead's brief, and the office runs them itself after the lead answers, in the job's folder.
Only exit codes decide: all pass → done, with "Checks passed" and each command's time in the thread; one fails → its
output goes back to the lead to fix (once by default, *When checks fail*), then the job ends **failed** with the output
on the job and a lesson asked for. Jobs without checks still get their evidence: if the last run of a command on the
job failed and nothing re-ran it, the closed job says so.

**The reviewer** covers jobs that have no checks (*Review jobs without checks*: never, when files changed (the
default), or every job; `reviewAnswers` 0/1/2). One Sonnet call with no tools reads the request and follow-ups, the
lead's answer, the diff (up to 40k characters) and the commands run, and replies PASS or FAIL with concrete problems:
part of the request not done, a bug in the diff, or a claim the diff and commands don't back up. Style never fails a
job. A FAIL goes back to the lead like a failed check (the same *When checks fail* retries). Because a reviewer is a
model and not an exit code, a job it still objects to after the retries closes **done** with the concerns flagged in
the thread, not failed. If the reviewer can't answer, the job closes on the lead's answer. Routines and the weekly
review are never reviewed. Its cost is added to the job's.

## Interrupted jobs and stuck agents

A job is **interrupted**, not failed, when the office restarts while it runs or its lead's process dies mid-turn
(`lib/recovery.js`). **Resume** sends the lead what already happened on the job (files changed, commands run with
their exit codes, its last progress notes, the last messages) and tells it to check the current state and not repeat
installs, migrations, deletions or messages. Interrupted jobs show under Needs you for three days. An agent working on
a job with no activity for 15 minutes (*Flag a stuck agent after*), while not waiting on you or on a command, puts a
banner on the job: **Ask for a status** or **Restart** (the job becomes interrupted, ready to resume).

## Project memory

What the office knows about each project, kept per project (`lib/project-memory.js`, `data/project-memory/`):
your **instructions** ("use pnpm"), **decisions** and **known failures** agents record with `remember_for_project`,
and an **outcome** line the office writes for every finished job (status, checks, files, cost, rating). A new job's
brief gets every instruction and only the few other entries most relevant to its text (shared words, rarer words
counting more), not the whole history; agents search the rest with `recall_project`. The Projects app shows each
project's memory, where you add instructions and forget entries.

## Shared files

When two agents edit the same file, both get an automatic heads-up (and a note from each other), and they
decide together who changes what. `colleagues` shows who is editing which files.

## Agents talking to each other

Every agent has `colleagues` (who is here), `send_message` (a note) and `ask` (a question that waits
for the answer). Mail reaches a busy agent through a PostToolUse hook (`lib/mail-hook.js`) right after its
next tool call; an idle lead gets it as a new turn. A lead who is waiting on its sub-agents is woken by
a question: `delegate` returns early, they answer, then `wait_for_team` resumes waiting. Conversations show in the
Mind feed, the Messages app and the job thread.

**Talk to the lead** (`lib/lead-chat.js`) is separate from the lead's running session: each reply is one Sonnet call with no
tools, written as the lead from its memory and office facts, so it answers while the lead is busy. It can only propose. On your
confirmation a scheduled job's request is rewritten, a running job gets the change as a follow-up, a finished job is reopened
with it, and a new job goes to that lead.

## Team libraries

Each team has documentation its agents read before deciding, and add to with `add_to_team_docs`
(the server writes the page, so read-only agents never get edit rights):

- `teams/<work team>/` — for your day-job team: INDEX can point at a local knowledge base, plus pages agents add
- `teams/personal/`, `teams/front-desk/`
- `teams/personal/projects/<Folder>.md` — **project handoffs** (Personal Projects only): when Renko finishes work on a
  project, or you wrap up, it saves the project's current state and a summary of the chat with `save_project_handoff`.
  Any later ticket that names the project (`RecipeBox`, `recipe box`…) starts with that handoff,
  so the work continues where it stopped. Shown in the Library under "Project handoffs"; the last 12 sessions are kept
  (`defaults.handoffSessions`).

Click the bookshelf in a room to read its library. Each lead **tidies** its library on its own after
6 new notes (`defaults.tidyAfterNotes`), when free: merging duplicates, verifying doubtful notes against the
code, and keeping INDEX.md current. It never edits the reference docs. "Tidy now" in the library forces it.

## Teams & projects (Settings)

Change each role's usual model and effort and its instructions, add roles to a team, add or edit projects (owner,
default lead effort, routing keywords and **checks before done**). Leads pick up changes when they're next idle. Roles
that come from `~/.claude/agents/*.md` keep their instructions there.

**A new team lead** (Teams & roles → New team lead, `lib/lead-wizard.js`). Explain in plain words what the lead should
look after, like you would to a new colleague; optionally give its name, team name and working folder. One Sonnet call
(no tools, a cent or two) drafts the rest the way the built-in leads are set up: what the team owns and doesn't (the dispatcher
routes with it), routing keywords, model and effort, the lead's instructions (how it works, how it checks its work,
what it must never do) and one to three specialists it can hire. You review and edit every field, then **Create**:
the lead starts as a permanent process under the dispatcher with its own library and message room; its keywords route matching
jobs straight to it (`roles.<lead>.keywords`, read by `scripts/route.js`), and a working folder of its own becomes a
project of the team. The office's standing rules (report progress, never commit or push, use permanent staff) are
added to whatever the instructions say. Without the model, the draft is a plain template from your own words.

## Overnight, chains, forks, walkthroughs and the preview

- **Overnight** (the Overnight page, or *Add to overnight queue* on New job): queued jobs wait until you press *Work while
  I sleep* with a spending cap, a finish time and how many jobs may run at once. A job that needs you stops counting, so
  the next one starts; while overnight jobs wait, the lead may open extra desks for the rest. Usage limits and the daily
  spending limit hold new work until they clear. At the cap, jobs in progress pause (spend is checked about every 20
  seconds, so it can pass the cap by what was under way). Plans wait for you unless you set an amount to approve under.
  The office asks the system to stay awake during a run (`systemd-inhibit`, `caffeinate`), and the run says if it can't.
  The report opens once when you come back, and goes to Telegram if linked.
- **Chains** (*Then…* on a job, or *Start after* on New job): the next job waits, then starts with the first one's answer
  and changed files as context. A failed or stopped parent, reviewer concerns, or changes still to apply hold it, and its
  thread says why. *Start now* always works.
- **Forks** (*⑂ fork* on a message): a new job with a different instruction, the conversation up to that moment as context,
  and its own worktree on a git project. The original isn't touched. The office only keeps a file's copy from before its
  first edit on a job, so a fork starts from the project as it is now and is told so.
- **Walkthrough** (Changes tab): on your click, one model call orders the changed files and says why each changed. Paths it
  invents are dropped and files it skips are still shown, marked.
- **Preview** (Preview tab): give the app's address or a command, or the lead calls `show_preview`. The page shows through a
  proxy on `localhost`, which is a different site from the office's `127.0.0.1`, so the office's cookie doesn't reach it,
  and the proxy strips it anyway. *Point at something*, click, and say what to change: the element, the page and a
  screenshot arrive as a follow-up. Browser mode can't take the screenshot. Sandboxed projects can only use an address.

## Plans approved automatically, and reminders

Preferences → Agents & teams → *Plans and reminders* sets, in `roster.json` defaults:
- **Ask for a plan before work above** (`planOverUsd`): the cost at which a lead must show you a plan first.
- **Approve plans automatically** (`autoApprovePlansUsd`, 0 = never) and **only while 5-hour usage is below**
  (`autoApproveUsageMax`): plans under that estimate go ahead by themselves; the job shows "approved automatically".
- **Approve, don't ask again here**: a button on the plan banner that approves this plan and every later one on that job.
- **Remind me when something waits** (`remindAfterMinutes`, quiet between `remindQuietHours`, 22:00–08:00): a plan,
  question or command that waits that long sends a reminder notification.

## Skills agents propose

Every agent with a team has `propose_skill`: a short skill (saved instructions) for itself or its whole team, with its
evidence (which jobs, what was repeated or went wrong). Proposals appear in the **Skills** app under *Proposed by agents*
(with a notification and a badge on the dock) with **Approve and install** or **Reject** and a note that goes back to
the agent as feedback. Approved skills live in `teams/<team>/skills/<name>/SKILL.md`; each agent's instructions list the
skills meant for it, and it reads one when a task matches. Proposing an existing name proposes an update, shown next to
the current version. The Skills catalog lists team skills with "(team)".

**Handing a skill to a teammate.** A lead (or anyone who delegates) adds `skills: ["fsm"]` to an assignment: up to three
team skills meant for the whole team or for that role (`for: <role>`). Each is loaded into the teammate's prompt in full,
so it does not depend on the teammate choosing to read it, together with what its frontmatter names:

- `source: ~/.claude/agents/fsm-analyst.md`: an agent file the skill builds on, included (without its frontmatter) rather
  than copied, so the two never drift apart.
- `preload: ~/.claude/docs/fsm-states.md, …`: reference docs, loaded like a role's `preload`.

A teammate is its role plus its skills: "Researcher + fsm" is a different person from a plain Researcher, reused with its
own memory and track record (`staff` shows the skills). The model choice keys on both, starting from the role's record for
a new combination. A name that is not a team skill is refused with the list of those that are.

## Your work team (local only)

The office supports a day-job team next to Personal Projects, but nothing about it lives in git: its lead, roles, project
and keywords are in your local `roster.json`/`projects.json`, its library in `teams/<team>/`, and its details in
`roster.json` → `defaults.workArea` (`name`, `repo`, `router`, `heading`, `covers`), which the ARMS memory map, the usage
reports and skill runs read. A team can use Claude Code's own skills from `~/.claude/skills`: set its
`team.claudeSkills` to a list of names, `"*"`, or `"work-area"` (every skill that mentions the work repository). Its agents
then get the `Skill` tool and a list of those skills in their instructions.
