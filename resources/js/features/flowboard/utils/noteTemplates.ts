// Starter Markdown for Account → Docs and Account → Meeting notes. `{{date}}` becomes today's date.

export interface NoteTemplate {
    id: string;
    name: string;
    description: string;
    /** Default title of a new page */
    title: string;
    body: string;
}

export const fillTemplate = (body: string, date: string) =>
    body.replace(/\{\{date\}\}/g, date);

// ---------------------------------------------------------------------------
// Docs
// ---------------------------------------------------------------------------

export const DOC_TEMPLATES: NoteTemplate[] = [
    {
        id: 'blank',
        name: 'Blank page',
        description: 'Start from an empty page',
        title: 'Untitled',
        body: '',
    },
    {
        id: 'tech-design',
        name: 'Technical design doc',
        description: 'Problem, goals, proposed design, alternatives, rollout',
        title: 'Technical Design: <Feature name>',
        body: `# Technical Design: <Feature name>

| | |
|---|---|
| **Author** | <name> |
| **Reviewers** | <names> |
| **Status** | Draft |
| **Last updated** | {{date}} |

## 1. Summary
One paragraph describing what is being built and why.

## 2. Background
Context the reader needs: current system, related work, links to earlier docs.

## 3. Goals and non-goals
**Goals**
- Goal 1
- Goal 2

**Non-goals**
- Out of scope 1

## 4. Proposed design
### 4.1 Architecture overview
Describe the components and how they interact.

### 4.2 Data model
| Field | Type | Description |
|---|---|---|
| \`id\` | string | Primary key |
| \`createdAt\` | timestamp | Creation time |

### 4.3 API changes
\`\`\`http
POST /api/v1/resource
Content-Type: application/json

{ "name": "example" }
\`\`\`

### 4.4 Error handling
How failures are detected, surfaced and retried.

## 5. Alternatives considered
| Option | Pros | Cons |
|---|---|---|
| Option A | | |
| Option B | | |

## 6. Security and privacy
Authentication, authorization, data retention, PII.

## 7. Testing plan
- [ ] Unit tests
- [ ] Integration tests
- [ ] Load test

## 8. Rollout plan
1. Ship behind a feature flag
2. Enable for internal users
3. Gradual rollout to 100%

## 9. Open questions
- Question 1
`,
    },
    {
        id: 'rfc',
        name: 'RFC',
        description: 'Request for comments on a proposal',
        title: 'RFC: <Title>',
        body: `# RFC: <Title>

- **Author:** <name>
- **Status:** Draft / In review / Accepted / Rejected
- **Created:** {{date}}
- **Discussion deadline:** <date>

## Summary
A short explanation of the proposal.

## Motivation
Why are we doing this? What problem does it solve and for whom?

## Detailed proposal
Explain the design in enough detail that someone familiar with the system could implement it.

## Drawbacks
Why should we *not* do this?

## Alternatives
What other designs were considered and why were they not chosen?

## Unresolved questions
- What needs to be decided before this is accepted?

## Feedback
| Reviewer | Verdict | Notes |
|---|---|---|
| | | |
`,
    },
    {
        id: 'adr',
        name: 'Architecture decision record',
        description: 'Record one architectural decision (ADR)',
        title: 'ADR-001: <Decision>',
        body: `# ADR-001: <Decision>

- **Status:** Proposed
- **Date:** {{date}}
- **Deciders:** <names>

## Context
What is the issue we are seeing that motivates this decision?

## Decision
What is the change that we are proposing and/or doing?

## Options considered
1. **Option A** — summary
2. **Option B** — summary
3. **Option C** — summary

## Consequences
**Positive**
- ...

**Negative**
- ...

## Follow-ups
- [ ] Update documentation
- [ ] Communicate to the team
`,
    },
    {
        id: 'api',
        name: 'API reference',
        description: 'Endpoint documentation with request / response examples',
        title: '<Service> API reference',
        body: `# <Service> API reference

Base URL: \`https://api.example.com/v1\`

## Authentication
All requests require a bearer token:

\`\`\`http
Authorization: Bearer <token>
\`\`\`

## Endpoints

### List items
\`GET /items\`

**Query parameters**
| Name | Type | Required | Description |
|---|---|:---:|---|
| \`limit\` | integer | No | Max results (default 20) |
| \`cursor\` | string | No | Pagination cursor |

**Response \`200 OK\`**
\`\`\`json
{
  "items": [{ "id": "itm_123", "name": "Sample item" }],
  "nextCursor": null
}
\`\`\`

### Create item
\`POST /items\`

**Body**
\`\`\`json
{ "name": "Sample item" }
\`\`\`

**Response \`201 Created\`**
\`\`\`json
{ "id": "itm_124", "name": "Sample item" }
\`\`\`

## Errors
| Status | Code | Meaning |
|---|---|---|
| 400 | \`bad_request\` | The request body is invalid |
| 401 | \`unauthorized\` | Missing or invalid token |
| 404 | \`not_found\` | Resource does not exist |
| 429 | \`rate_limited\` | Too many requests |

## Changelog
- **{{date}}** — Initial version
`,
    },
    {
        id: 'prd',
        name: 'Product requirements (PRD)',
        description: 'Problem, users, requirements and success metrics',
        title: 'PRD: <Product / feature>',
        body: `# PRD: <Product / feature>

| | |
|---|---|
| **Product owner** | <name> |
| **Status** | Draft |
| **Target release** | <version / date> |
| **Last updated** | {{date}} |

## Problem statement
What user problem are we solving? Include evidence (data, feedback, research).

## Target users
- **Primary:** ...
- **Secondary:** ...

## Goals and success metrics
| Goal | Metric | Target |
|---|---|---|
| Improve activation | % users completing onboarding | +10% |

## User stories
- As a **<user>**, I want **<capability>** so that **<benefit>**.

## Requirements
| # | Requirement | Priority |
|---|---|---|
| 1 | ... | Must have |
| 2 | ... | Should have |
| 3 | ... | Nice to have |

## Out of scope
- ...

## Design
Links to mockups / prototypes.

## Risks and dependencies
- ...

## Launch checklist
- [ ] Engineering complete
- [ ] QA sign-off
- [ ] Docs and support ready
- [ ] Announcement prepared
`,
    },
    {
        id: 'readme',
        name: 'README',
        description: 'Project overview, setup and usage',
        title: 'README',
        body: `# Project name

Short description of what this project does and who it is for.

## Features
- Feature one
- Feature two

## Getting started

### Prerequisites
- Node.js 20+

### Installation
\`\`\`bash
git clone https://example.com/org/project.git
cd project
npm install
\`\`\`

### Running locally
\`\`\`bash
npm run dev
\`\`\`

## Configuration
| Variable | Default | Description |
|---|---|---|
| \`PORT\` | \`3000\` | HTTP port |

## Usage
Examples of how to use the project.

## Contributing
1. Fork the repo
2. Create a branch: \`git checkout -b feature/my-change\`
3. Open a pull request

## License
MIT
`,
    },
    {
        id: 'runbook',
        name: 'Runbook',
        description: 'Operational steps for a service or alert',
        title: 'Runbook: <Service / alert>',
        body: `# Runbook: <Service / alert>

- **Owner team:** <team>
- **On-call channel:** <channel>
- **Last reviewed:** {{date}}

## Overview
What the service does and what this alert means.

## Severity
| Level | Condition | Response time |
|---|---|---|
| SEV1 | Full outage | Immediately |
| SEV2 | Degraded | 30 minutes |

## Diagnosis
1. Check the dashboard: <link>
2. Check recent deploys
3. Inspect logs:
   \`\`\`bash
   kubectl logs deploy/service --since=15m
   \`\`\`

## Mitigation
- **Roll back:** \`./deploy.sh rollback\`
- **Scale up:** ...

## Escalation
| Contact | When |
|---|---|
| Team lead | After 30 minutes without mitigation |

## Related
- Architecture doc: <link>
`,
    },
    {
        id: 'postmortem',
        name: 'Incident postmortem',
        description: 'Blameless review of an incident',
        title: 'Postmortem: <Incident>',
        body: `# Postmortem: <Incident>

| | |
|---|---|
| **Date** | {{date}} |
| **Severity** | SEV2 |
| **Duration** | <hh:mm> |
| **Author** | <name> |
| **Status** | Draft |

## Summary
What happened, in two or three sentences.

## Impact
Who was affected and how (users, requests, revenue).

## Timeline
| Time (UTC) | Event |
|---|---|
| 10:02 | Alert fired |
| 10:10 | Incident declared |
| 10:45 | Mitigated |

## Root cause
The underlying reason the incident happened.

## What went well
- ...

## What went wrong
- ...

## Action items
| Action | Owner | Due | Status |
|---|---|---|---|
| Add alert for X | <name> | <date> | Open |

> This postmortem is blameless: focus on systems and processes, not individuals.
`,
    },
    {
        id: 'release-notes',
        name: 'Release notes',
        description: 'What changed in a release',
        title: 'Release notes: v1.0.0',
        body: `# Release notes: v1.0.0

_Released {{date}}_

## Highlights
- **Headline feature** — short description.

## New
- ...

## Improved
- ...

## Fixed
- ...

## Breaking changes
> Describe what users must change, with a migration example.

\`\`\`diff
- oldCall()
+ newCall()
\`\`\`

## Known issues
- ...
`,
    },
    {
        id: 'onboarding',
        name: 'Onboarding guide',
        description: 'First-week guide for a new team member',
        title: 'Onboarding guide',
        body: `# Onboarding guide

Welcome to the team! This page gets you productive in your first week.

## Day 1
- [ ] Get laptop and accounts set up
- [ ] Join team channels
- [ ] Meet your onboarding buddy

## Week 1
- [ ] Set up the development environment
- [ ] Ship a small first change
- [ ] Read the architecture overview

## Key links
| Resource | Link |
|---|---|
| Team wiki | <link> |
| Dashboards | <link> |

## Who to ask
| Topic | Person |
|---|---|
| Product | <name> |
| Infrastructure | <name> |
`,
    },
    {
        id: 'howto',
        name: 'How-to guide',
        description: 'Step-by-step instructions for one task',
        title: 'How to <do something>',
        body: `# How to <do something>

**Goal:** what the reader will achieve.
**Time:** ~10 minutes

## Before you start
- Requirement 1

## Steps
1. First step
2. Second step
   \`\`\`bash
   example-command --flag
   \`\`\`
3. Third step

## Verify
How to check it worked.

## Troubleshooting
| Problem | Fix |
|---|---|
| Error X | Do Y |
`,
    },
];

// ---------------------------------------------------------------------------
// Meeting notes
// ---------------------------------------------------------------------------

export const MEETING_TEMPLATES: NoteTemplate[] = [
    {
        id: 'general',
        name: 'General meeting',
        description: 'Agenda, discussion, decisions, action items',
        title: 'Meeting notes',
        body: `# Meeting notes

| | |
|---|---|
| **Date** | {{date}} |
| **Time** | 10:00 – 10:30 |
| **Facilitator** | <name> |
| **Note taker** | <name> |
| **Attendees** | <names> |

## Agenda
1. Topic one
2. Topic two
3. Any other business

## Discussion
### Topic one
- Key point
- Key point

### Topic two
- Key point

## Decisions
- **Decision:** ...

## Action items
- [ ] Action — **Owner:** <name> — **Due:** <date>
- [ ] Action — **Owner:** <name> — **Due:** <date>

## Next meeting
<date / time>
`,
    },
    {
        id: 'standup',
        name: 'Daily standup',
        description: 'Yesterday, today, blockers per person',
        title: 'Daily standup',
        body: `# Daily standup — {{date}}

| Member | Yesterday | Today | Blockers |
|---|---|---|---|
| <name> | | | None |
| <name> | | | None |

## Blockers to follow up
- [ ] ...

## Announcements
- ...
`,
    },
    {
        id: 'sprint-planning',
        name: 'Sprint planning',
        description: 'Sprint goal, capacity and committed work',
        title: 'Sprint planning',
        body: `# Sprint planning — Sprint <n>

- **Date:** {{date}}
- **Sprint dates:** <start> → <end>
- **Attendees:** <names>

## Sprint goal
> One sentence describing what this sprint delivers.

## Capacity
| Member | Available days | Notes |
|---|---|---|
| <name> | 10 | |

## Committed items
| Item | Estimate | Owner |
|---|---|---|
| ... | 3 | <name> |

## Risks and dependencies
- ...

## Action items
- [ ] ...
`,
    },
    {
        id: 'retro',
        name: 'Retrospective',
        description: 'What went well, what to improve, actions',
        title: 'Sprint retrospective',
        body: `# Sprint retrospective — Sprint <n>

- **Date:** {{date}}
- **Facilitator:** <name>
- **Attendees:** <names>

## What went well 👍
- ...

## What could be improved 🔧
- ...

## Ideas / experiments 💡
- ...

## Action items
| Action | Owner | Due |
|---|---|---|
| ... | <name> | <date> |

## Follow-up from last retro
- [ ] ...
`,
    },
    {
        id: 'one-on-one',
        name: '1:1',
        description: 'Check-in, topics, feedback and goals',
        title: '1:1',
        body: `# 1:1 — <name> / <name>

**Date:** {{date}}

## Check-in
How are things going overall?

## Topics
- **From <name>:** ...
- **From <name>:** ...

## Feedback
- ...

## Goals and growth
- ...

## Action items
- [ ] ...
`,
    },
    {
        id: 'client',
        name: 'Client meeting',
        description: 'Objectives, requirements, next steps with a client',
        title: 'Client meeting',
        body: `# Client meeting — <Client name>

| | |
|---|---|
| **Date** | {{date}} |
| **Client attendees** | <names> |
| **Our attendees** | <names> |
| **Project** | <project> |

## Objectives
- ...

## Discussion summary
- ...

## Client requirements / requests
| # | Request | Priority | Notes |
|---|---|---|---|
| 1 | ... | High | |

## Decisions
- ...

## Next steps
- [ ] Send follow-up email — **Owner:** <name> — **Due:** <date>
- [ ] ...
`,
    },
    {
        id: 'kickoff',
        name: 'Project kickoff',
        description: 'Scope, roles, timeline and risks',
        title: 'Project kickoff',
        body: `# Project kickoff — <Project>

- **Date:** {{date}}
- **Attendees:** <names>

## Background
Why this project, why now.

## Scope
**In scope**
- ...

**Out of scope**
- ...

## Roles
| Role | Person |
|---|---|
| Sponsor | <name> |
| Project lead | <name> |
| Engineering | <names> |

## Milestones
| Milestone | Target date |
|---|---|
| Design complete | <date> |
| Beta | <date> |
| Launch | <date> |

## Risks
- ...

## Action items
- [ ] ...
`,
    },
];
