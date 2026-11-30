# Security

Agentic OS runs AI agents that can read and change files and run commands on your computer, on your behalf. This page
explains what protects you, what you should know, and how to report a problem.

## What protects you

- **Local only.** The backend listens on `127.0.0.1` (the optional [phone page](#the-phone-page) is separate and off by default) and refuses any request without the app token
  (`data/app-token`, created on first start and readable only by your user). The window presents the token once for a
  session cookie, and links to other sites open in your browser, not inside the app.
- **Your login, your data.** Agents use your own Claude Code login. Jobs, conversations, memories and configuration
  stay in this folder (`data/`, `teams/`, `roster.json`, `projects.json`, all ignored by git).
- **Edits stay in scope.** An agent edits only inside its job's project and scratch folders; anything else is blocked
  with a request you can approve or refuse. Every file is saved before an agent's first edit on a job, so the job's
  changes can be undone.
- **Commands ask first.** Terminal commands follow the mode you choose in Preferences: ask (the default), allow, or
  off. Commands on the block list never run.
- **Agents never commit or push.** They are told not to, and the agent eval checks that they don't. A job's changes are
  committed only when you click Commit on it: you see the files and the message first, only that job's files go in, and
  nothing is pushed. Each commit is written to the record of decisions.
- **Secrets stay out of what agents keep.** A memory, team-library page or lesson that contains something that looks
  like a password, key or token is refused, so secrets don't end up in files the agents re-read on every job.

## What you should know

- Agents act with your user's permissions inside the scope above. Review plans and command requests before approving
  them, especially in repositories that matter.
- Text an agent reads (web pages, files, issues) can contain instructions. Agents treat it as data, but no defence
  against prompt injection is perfect; keep command approval on for untrusted material.
- Anything sent to an agent is sent to Anthropic's API as part of the prompt, under your Claude account's terms.

## The phone page

Preferences → Connectors → Phone turns on a read-only page for your phone. It is off by default, and it is the one part
of Agentic OS that answers anything other than this computer.

- It is a separate server on its own port. It serves one page, a summary for it, and pairing; it has no route into the
  office's API, so it cannot start, approve, change or stop anything.
- The summary holds job numbers, titles, states and costs, who is working, the first line of a finished job's answer and
  your usage, with anything that looks like a credential blanked. It never holds a conversation, a request's text or a file.
- A phone pairs with a one-time code shown in the window (three minutes, single use; six wrong codes cancel it) and
  gets a random token in a cookie. Only the token's hash is kept (`data/phone.json`). Paired phones are listed and can
  be removed, and pairing, removal and turning the page on or off are written to the record of decisions.
- **It is plain HTTP.** Anyone who can read your network's traffic can read the summary and copy a phone's cookie.
  Turn it on only on a network you trust, or reach it over a VPN such as Tailscale. Do not forward its port to the internet.

## Team files

A team file from someone else holds instructions an agent will follow. Importing one only adds a template: known
fields are kept as bounded plain text, everything else is dropped, and nothing is created until you review it in the
new-lead form. Read the instructions before you create the lead. An exported team leaves out jobs, memory, library
pages and paths, and a team whose instructions contain a credential is not exported.

## Reporting a vulnerability

Please report security problems privately through
[GitHub's private vulnerability reporting](https://github.com/Renis032/AgenticOS/security/advisories/new), not as a
public issue. Include what you found, how to reproduce it, and what an attacker could do with it. You'll get an answer
within a week.

Only the latest version on `main` receives security fixes.
