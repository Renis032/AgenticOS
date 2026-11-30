# Agentic OS

[![CI](https://github.com/Renis032/AgenticOS/actions/workflows/ci.yml/badge.svg)](https://github.com/Renis032/AgenticOS/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node.js 18+](https://img.shields.io/badge/node-%3E%3D18-339933)
![Platform: Linux, macOS, Windows](https://img.shields.io/badge/platform-Linux%20%C2%B7%20macOS%20%C2%B7%20Windows-555)
![No runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)

**A permanent team of Claude agents, run like an operating system.** Every agent is a process in one live tree, every
task is a job, and the team remembers what it learned. A desktop app over a local Node backend, using your Claude Code
login: a native window on Ubuntu, an Electron app on macOS, Windows and other Linux, or your browser anywhere.
Everything runs on your computer.

![Today: what needs you, who is working, what finished](docs/screenshots/today.png)

## What's new in 0.2

- **See where a job's time went**: the timeline is a waterfall with every tool call, the time spent waiting for you, and check runs.
- **Close the loop yourself**: comment on a job's diff line by line, then commit its files with a message you review.
- **Charts that answer questions**: spend by team, usage against the limit with a projection, and cost per successful job over time.

Everything else is in [CHANGELOG.md](CHANGELOG.md).

![Approving a plan, then the job finishing with its checks passed](docs/screenshots/demo.gif)

## Why

A single chat forgets everything when it ends, does all the work on the most expensive model, and you can't see what
it's doing or what it costs. Agentic OS gives you a standing team instead:

- **Leads that keep their memory.** Each lead owns an area (your day job, your personal projects…), keeps notes and a
  team library, and picks up a project where its last session ended.
- **Work goes to the right place.** A dispatcher (or plain routing rules, for free) hands each job to the lead who owns
  it; leads hire specialists for parallel or long work.
- **"Done" means checked.** The office runs each project's checks itself after the lead answers; only real exit codes
  close a job, and a failure goes back to the lead with the output.
- **You stay in control.** Big jobs start with a plan and a cost estimate you approve; terminal commands, web access
  and edits outside a job's project follow rules you set; agents never commit or push, and a job's changes are
  committed only when you click Commit.
- **It gets cheaper and better on its own.** Mechanical work goes through exact, free scripts instead of the model;
  the model and effort for each task are chosen by expected value; failed or reworked jobs turn into lessons.

## Features

- **Jobs** with live progress, per-job cost, follow-ups, plans, questions with one-click answers, terminal-command
  approvals, and reminders when something needs you
- **Checks before done**: a project's checks (`npm test`, `make`…) run by the office after the lead answers; real exit
  codes decide, failures go back to the lead, and the evidence stays on the job; jobs without checks get a reviewer
  that reads the request, answer and diff
- **The office in your own Claude Code sessions**: an MCP server (`lib/mcp-office.js`) lets any terminal chat search
  the office's jobs, memories, libraries, project memory and handoffs, read-only and free
- **Recovery**: a job interrupted by a restart or a crash resumes with what already happened, so nothing is done
  twice; a stuck agent is flagged; stopping a job stops everything it started
- **Overnight mode**: queue jobs, press *Work while I sleep*, and the office works through them around your usage limits
  and a spending cap. Anything that needs you waits without blocking the rest, and in the morning there's one report
- **Live preview**: see the app a job is building on its page, click what looks wrong, say what to change; the element
  and a screenshot go to the lead
- **Jobs that follow from jobs**: chain them ("then do this", with the result passed along), fork one from any moment
  of its thread to try another way, and get a guided walkthrough of what a job changed
- **Review and commit**: click a line of a job's diff to comment on it and send the comments to the lead together;
  when you are happy, commit that job's files with a drafted message you edit. Your other changes stay out of it and
  nothing is pushed
- **A timeline you can read**: a waterfall of every agent's turns and tool calls, the time a plan or question waited
  for you, check runs, and which tools took the time; chains and forks drawn as a graph
- **Separate workspaces**: two jobs on the same git project each work in their own git worktree; you review the diff
  and apply it, nothing is committed
- **Project memory**: your instructions, decisions and known failures per project; each job gets only what is
  relevant to it, not the whole history
- **New team leads from a description**: say what the lead should look after; the office drafts its routing,
  instructions and specialists for you to review
- **Talk to a lead** (Messages): questions answered from the lead's memory and jobs while it keeps working; new jobs and
  job changes appear as cards you edit and confirm
- **Knowledge search**: agents search their team's library, handoffs, memory and project memory by words and, with an
  Ollama embedding model, by meaning; the best passages join a new job's brief
- **Job priority**: urgent jobs go first, routines default to low, and a limit keeps leads from taking on too much at once
- **Processes**: every agent as a process with model, effort, state, current job, activity and cost
- **Brain**: everything the agents know (memories, libraries, skills, handoffs, projects) as one searchable graph,
  plus how jobs flow and what to improve
- **Projects**: where each personal project stands, with one-click *Continue*
- **Ask the office** (Ctrl+J): "what did Renko do yesterday?", "why did #37 cost $22?", answered from your own jobs,
  memories and libraries for under a cent
- **Cost per successful job**, per lead and per project and week by week, next to your plan's usage windows with a
  projection of when you would reach the limit; plans show what they will likely cost from how past estimates turned
  out; work is held, resumed or scheduled around the limits, with an optional daily spending cap
- **Find and repeat**: filter jobs by state, project, lead, date and cost; start a job from a template and have it
  repeat as a routine
- **Share a team**: export a lead with its instructions and specialists as a file; import one and review it before
  anything is created
- **On your phone**: with a Telegram bot you can approve, answer and start jobs; a read-only page on your own network
  (off by default, paired with a one-time code) shows what waits for you and who is working
- **Access controls**: web access on or off, folders agents may always edit, commands that never run or run without
  asking, and lessons you review before agents use them
- **Undo** for every file an agent changed, per job
- **Three looks** (Champagne, Graphite, Midnight), each light and dark
- **Self-tests**: unit tests, an API check and a window check that run on a throwaway office and spend nothing, and an
  agent eval that checks the agents still follow the rules after their instructions change

## Try it in 30 seconds

```bash
git clone https://github.com/Renis032/AgenticOS.git ~/agent-workplace && cd ~/agent-workplace
./agentos demo
```

The demo opens a throwaway office for **Fernhill Outdoor**, a made-up online shop for hiking gear, as if it had run its
work through the office for twelve weeks. It needs no Claude account and spends nothing: the agents are stand-ins with
canned answers. There are three teams (engineering, marketing, market research) with their specialists, four projects
with real files, and about 70 finished jobs with costs, plans, failed checks and ratings, so every chart has something
to show. Things to try:

- **Approve the plan** on the back-in-stock job and watch it finish with its checks passing.
- **Answer Iris's question** about the December newsletter with one click.
- Open the checkout fix, go to **Changes**, click a line to comment on it, then **Commit** it (to the demo's own repository).
- See **Processes** (two specialists are working for Theo), **Usage** and the **Timeline** of a finished job.

Close the window and the demo is gone. It takes about a minute to set up.

## Install

One command on Linux, macOS or WSL. It checks what's needed, offers to install Claude Code with Anthropic's own
installer, clones the office into `~/agent-workplace`, runs the setup and opens it (it never uses `sudo`):

```bash
curl -fsSL https://raw.githubusercontent.com/Renis032/AgenticOS/main/install.sh | bash
```

On Windows, use the [desktop app](#desktop-app-macos-windows-linux). Releases have a Linux AppImage and .deb attached
([latest](https://github.com/Renis032/AgenticOS/releases/latest)). Or install by hand:

You need **Node.js 18+** and **[Claude Code](https://claude.com/claude-code)** (`claude` on your `PATH`), signed in
with your Claude login or given an Anthropic API key in Preferences → Account. On Ubuntu (or another Linux with GTK) the
desktop window needs `sudo apt install python3-gi gir1.2-webkit2-4.1` (`gir1.2-webkit2-4.0` on Ubuntu 22.04; add
`python3-gi-cairo` for screenshots in a job's preview); on macOS, WSL or a Linux without it, the office
opens in your default browser instead (`./agentos --browser` asks for that anywhere). Nothing to `npm install`: the
app has no dependencies.

```bash
./agentos          # first run: a short setup (checks what's missing, asks where your projects live), then the window
```

Setup writes `roster.json` (your team) and `projects.json` (your projects). Both stay on your machine: git ignores
them, along with `data/` (jobs, conversations, logs) and `teams/` (each team's library, skills and project handoffs).
Run `./agentos setup` again any time.

```bash
./agentos --browser            # open the office in your default browser (a one-time link; the token never goes in a URL)
./agentos status               # is it running, how many processes and jobs
./agentos restart --when-idle  # finish running work, check the new version, then restart; the window reloads
./agentos stop [-f]            # stop; refuses while agents work unless -f
./agentos install              # add it to the applications menu (uninstall removes it)
./agentos autostart on         # start at login, in the tray
```

### Desktop app (macOS, Windows, Linux)

`desktop/` is an Electron app with the office's server and window in one program: no Node install needed, a tray
icon, notifications, closing to the background and start at login, like the Ubuntu window. Claude Code still has to
be installed (the app tells you if it is missing).

```bash
cd desktop && npm install      # needs Node 22.12+ to build (Electron 45); the office itself still runs on Node 18
npm start                      # run it from this checkout: the office is this folder, as with ./agentos
npm run dist:linux             # AppImage and .deb in desktop/dist; dist:mac (on a Mac) and dist:win build the others
```

An installed app keeps the office in your app-data folder (`~/.config/Agentic OS/office`, `~/Library/Application
Support/Agentic OS/office`, `%APPDATA%\Agentic OS\office`) and refreshes its code on each update; your `data/`,
`teams/`, `roster.json` and `projects.json` there are never touched. Releases for macOS and Windows need code
signing (an Apple Developer ID and notarization; a Windows code-signing certificate) so they open without warnings.

## Day to day

- **Start a job**: `N` (or Ctrl+N), write the task, pick a project or let routing decide. Name a personal project
  (e.g. "continue recipe-box") and the lead starts from where its last chat ended.
- **Talk to it** in the job: Enter sends; ↑ in the empty box takes back a message the agent hasn't picked up yet, and *send now* on it delivers it mid-task.
  The strip under the conversation shows who is working on what and what it has cost so far.
- **When an agent needs you** (a question, a plan, a command to run) the job says *needs you*, you get a notification,
  and reminders follow if it waits. Questions come with one-click answers (keys 1–5). Plans under an amount you choose
  can be approved automatically. With a Telegram bot linked, all of it reaches your phone too, and from the chat you
  can start, follow up, pause and stop jobs and see who is working on what (send `/help` to the bot).
- **Give a project checks** in Teams & roles → Projects (e.g. `npm test ;; npm run lint`), or per job under *Checks and
  workspace*: a job is done only when they pass.
- **Add a team lead** in Teams & roles → *New team lead*: describe what it should look after, review the draft, create.
- **Brain** (`B`), **Today** (`D`, the start page), **Projects** (`O`), **Skills**, and **Preferences** (Ctrl+,).
- **In the background**: close the window while jobs run and it waits in the tray.
- **What a job cost and why**: `node scripts/job-cost.js 28`.

## Good practices built in

| Area | What the office does |
|---|---|
| **Verification** | Project checks run by the office, with real exit codes deciding · a reviewer for jobs without checks · plan acceptance criteria with evidence · lessons from failed or reworked jobs |
| **Evals** | A scheduled agent eval on a cheap model in a throwaway office · an automatic gate when agents' instructions change, rechecked before it counts as a regression · rollback to the last good instructions |
| **Reliability** | Retries with growing waits for temporary API errors · a circuit breaker with a single test turn · crash and restart recovery that avoids repeating work · a stuck-agent watchdog · daily backups and damaged-state recovery |
| **Load and scheduling** | Job priority · a limit on lead jobs at once (never holding a job already running, so it can't deadlock) · a limit on specialists · parallel desks for busy leads · work held near usage limits · an overnight queue |
| **Retrieval and memory** | BM25 merged with embeddings by reciprocal rank fusion, falling back to words alone · knowledge scoped per team · per-project memory where each job gets only what is relevant · fresh sessions per job with handoffs |
| **Cost** | Models and effort chosen by expected value · free scripts for mechanical work · per-job budgets and a daily cap · context-size reminders · cost per successful job |
| **Security** | Local-only server behind an app token · outside text fenced as data, with web tools and network commands off on those jobs · Docker sandbox per project · edit scopes and git worktrees · command approval · secret detection |
| **Human control** | Plan approval with a cost estimate, checked against how past estimates turned out · confirmation cards · per-job undo · line comments on a job's diff · agents never commit or push; you commit a job's files with one click |
| **Observability** | A live process tree · a job timeline as a waterfall of turns, tool calls, waits and checks, with replay · a trace per job with OpenTelemetry export · spend, limits and cost per success as charts · a hash-chained record of decisions, shown in Health |
| **Testing** | Unit tests for the pure parts · an API check and a click-through window check on a throwaway office with stand-in agents, spending nothing · type checking for files that opt in |

The network limit on outside-text jobs matches known commands and can be got around, so a project that takes outside
jobs should also use the Docker sandbox. The decision record shows tampering; it can't prevent it.

## How it differs from subagents in a Claude Code chat

| | A Claude Code chat with subagents | Agentic OS |
|---|---|---|
| **Lifetime** | Ends with the chat | Leads are permanent processes with memory, a team library and project handoffs |
| **Who decides "done"** | The model says so | The office runs the project's checks; exit codes decide, and failures go back |
| **Several jobs at once** | One conversation | A queue with priority, parallel desks, a worktree per job on the same project |
| **Cost** | One model for everything, shown per session | A model and effort per task, free scripts for mechanical work, cost per successful job |
| **When you are away** | Waits in a terminal | Notifications, Telegram, an overnight queue with a spending cap |
| **What happened** | Scroll back | A timeline, a trace, per-job undo, a record of every approval |

It is built on Claude Code, not instead of it: every agent is a `claude` process, and your own chats can search the
office's jobs and memory through its MCP server.

## Roadmap

Not promises, and in no fixed order:

- Signed macOS and Windows builds attached to releases
- Team files that carry a team's skills and library pages, not only its instructions
- HTTPS and a QR code for pairing on the phone page
- Type checking for the rest of the server, and for the window's code
- More of the window's code split by app, with tests for the pure parts of it

Ideas and problems are welcome as [issues](https://github.com/Renis032/AgenticOS/issues).

## How it works

```mermaid
flowchart LR
  you([You]) --> win[Window<br/>WebKitGTK]
  win -- token-protected HTTP --> srv[Node server<br/>jobs · state · limits]
  srv -- routing rules --> lead
  srv -- no rule matched --> disp[Dispatcher<br/>Haiku]
  disp -- assign --> lead[Leads<br/>one long-running claude each]
  lead -- delegate --> staff[Specialists<br/>started per task]
  lead & staff -- office tools over MCP --> srv
  lead & staff -- hook on every tool call --> srv
  lead & staff --> files[(Your projects)]
```

Each agent is a real `claude` process speaking stream-json. The office gives them its own tools over MCP (delegate,
plans, questions, scripts, memory, team library) and a hook on every tool call that saves files before edits (for
undo), redirects mechanical shell commands to scripts, and delivers mail between agents. More in
[docs/architecture.md](docs/architecture.md).

## Screenshots

| | |
|---|---|
| ![A job waiting for plan approval](docs/screenshots/job-plan.png) | ![A finished job whose checks passed](docs/screenshots/job-checks.png) |
| **A job that needs you.** The lead proposes a plan with a cost estimate; approve, change or reject it in place. | **Checked, not just claimed.** The office ran the project's checks after the answer; only exit codes close the job. |
| ![Projects, their handoffs and what the office remembers](docs/screenshots/projects.png) | ![Plan usage with a projection, spend by team and model, and activity](docs/screenshots/usage.png) |
| **Projects.** Where each project stands, from its handoff, and what the office remembers about it. | **Usage.** Both plan windows with a projection to the reset, spend by team and by model, and half a year of activity. |
| ![Drafting a new team lead](docs/screenshots/lead-wizard.png) | ![The brain's knowledge map](docs/screenshots/brain.png) |
| **A new team lead** drafted from a plain description, shown here in the Graphite look. | **Brain.** Agents, memories, library pages, skills, handoffs and projects as one graph you can drag, search and scrub through time. |
| ![The process tree](docs/screenshots/processes.png) | ![A finished job in the light theme](docs/screenshots/jobs-light.png) |
| **Processes.** Every agent as a process: model and effort, state, current job, activity and cost. | **Light or dark**, following the system or picked in Preferences. |
| ![Talking to a lead, with a draft job to confirm](docs/screenshots/talk-lead.png) | ![Reliability, the record of decisions, lessons and the agent eval in Health](docs/screenshots/reliability.png) |
| **Talk to a lead.** Ask a question or request a job; what it drafts waits on a card for you to edit and confirm. | **Health.** Service state, the job limit, knowledge search, who decided what, lessons kept each week and the agent eval run by run. |
| ![The overnight queue](docs/screenshots/overnight.png) | ![A job's timeline with trace export](docs/screenshots/job-timeline.png) |
| **Overnight.** Queue jobs, set a spending cap and read one report in the morning. | **Timeline.** A waterfall of turns, tool calls, waits and checks, with replay and an OpenTelemetry trace export. |
| ![The New job page with a priority chosen](docs/screenshots/new-job.png) | ![A job's diff with the commit card open](docs/screenshots/job-changes.png) |
| **New job.** Choose the project, priority and effort, or let the office decide. | **Review and commit.** Comment on a line of the diff, or commit that job's files with a message you edit. |

All screenshots come from the demo office, a made-up shop (`npm run screenshots` regenerates them).

## Privacy and safety

- The backend listens only on `127.0.0.1` and answers only requests carrying the app token (`data/app-token`, readable
  only by you).
- Your jobs, conversations, memories and configuration never leave your computer except as prompts to Claude through
  your own Claude Code login.
- Agents edit only inside the job's project (other folders ask first), run terminal commands only as you allow, reach
  the web only if you let them, and never commit or push (a commit happens only when you click Commit on a job). Jobs from GitHub issues or email get no web tools or network
  commands, and every office command on them asks first. Every change can be undone per job, and stopping a job
  stops every process it started.

- The read-only phone page is off unless you turn it on. While it is on, a second server answers devices on your
  network that you have paired; it has no way to start or change anything.

See [SECURITY.md](SECURITY.md) for the full picture and how to report a problem.

## Documentation

| Page | What's in it |
|---|---|
| [Architecture](docs/architecture.md) | the parts, how a job flows through them, and where each piece of code lives |
| [Agents and jobs](docs/agents.md) | who works here, how jobs flow, models, plans, terminal commands, skills, handoffs, libraries |
| [The window and its apps](docs/window.md) | the title bar, menus, Preferences, and every app (Processes, Jobs, Projects…) |
| [The brain](docs/brain.md) | the knowledge graph, the decision flow and the optimizer, with every rule and number explained |
| [Scripts](docs/scripts.md) | the scripts agents use instead of doing mechanical work by hand |
| [ARMS](docs/arms.md) | apps, routines, memory and skills from the ARMS guide |
| [Operations](docs/operations.md) | usage limits, costs, restarting and checks, tray and autostart, backups |

## Development

```bash
npm install        # development tools only (ESLint)
npm test           # syntax of every file, the unit tests, and the API check on a throwaway office (under a minute, nothing spent)
npm run test:unit  # the unit tests alone (test/, a second)
npm run lint
npm run typecheck  # files marked // @ts-check; needs: npm install --no-save typescript@5.6 @types/node@18
npm run test:ui    # clicks through the whole window (about a minute; on Xvfb when installed, else offscreen)
npm run screenshots  # regenerates docs/screenshots from the demo office
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the layout, conventions and how to send a change, and
[CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## License

[MIT](LICENSE) © 2026 Renis Myumyun
