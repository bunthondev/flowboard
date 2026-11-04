# Flowboard

A whiteboard and flowchart app with shared live rooms, plus Docs, Tasks and Meeting notes.
Laravel 13 + Inertia 3 (React 19, TypeScript) + PostgreSQL + Laravel Reverb.

It works without an account: everything is saved in the browser. Signed in, the workspace syncs to the
account across devices. Anyone with a room link can edit (`/r/{code}`) or watch (`/s/{token}`) live, guests included.

![The whiteboard with a sample flow](docs/screenshots/board.png)

## Features

Screenshots use sample content. They live in `docs/screenshots/`.

### Whiteboard

**Drawing tools.** The rail on the left holds select, pan, pen / highlighter / eraser, flow cards, flowchart
shapes, step badges, arrows, branch splits, text, text diagrams, artboards and images.

| Flowchart shapes (searchable, 120+)            | Pen, highlighter, eraser                   |
| ---------------------------------------------- | ------------------------------------------ |
| ![Shape menu](docs/screenshots/shape-menu.png) | ![Pen menu](docs/screenshots/pen-menu.png) |

**Styling and editing.** Selecting an element shows a style bar at the bottom: colour, fill, order, lock,
edit, copy, duplicate and delete. Right-click opens the same actions plus _Add connected node_,
_Save as template_ and _Zoom to selection_.

| Style bar and colour picker                        | Context menu                                       |
| -------------------------------------------------- | -------------------------------------------------- |
| ![Colour picker](docs/screenshots/style-color.png) | ![Context menu](docs/screenshots/context-menu.png) |

**Multi-select.** Select several elements to align, distribute, group, restyle connectors, or drag a corner
handle to scale them together. Connectors stay attached as you move or resize.

![Scaling a multi-selection](docs/screenshots/multi-select-scale.png)

**Templates.** 53 templates in nine categories (process, software, data, product & UX, planning,
team & business, strategy, learning), plus your own saved selections.

![Template gallery](docs/screenshots/templates.png)

| Cloud infrastructure                                         | Swimlane process                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| ![Cloud infrastructure](docs/screenshots/template-cloud.png) | ![Swimlane process](docs/screenshots/template-swimlane.png) |

**Diagrams from text.** _From text_ turns `A -> B -> C` lines, an outline or Mermaid code (flowchart,
sequence, state, ER, class, mindmap) into editable shapes and arrows. _Copy prompt_ gives you a prompt to ask
an AI for the Mermaid code.

| Mermaid code                                 | Result on the board                                        |
| -------------------------------------------- | ---------------------------------------------------------- |
| ![From text](docs/screenshots/from-text.png) | ![Inserted diagram](docs/screenshots/from-text-result.png) |

The **text diagram** tool on the rail writes a flow, mind map, table, notes or page layout in place, with a live
preview:

![Text diagram drawer](docs/screenshots/text-diagram.png)

**Auto-layout.** _Layout_ arranges connected nodes top to bottom or left to right (Shift+L).

![Layout menu](docs/screenshots/auto-layout.png)

**Presenting and exporting.** _Present_ walks through the numbered steps one at a time. _Export_ saves the view
or all content as PNG (1x–4x) or SVG with embedded fonts, saves and opens the project as JSON, and imports
artboards.

| Presentation walkthrough                           | Export menu                                      |
| -------------------------------------------------- | ------------------------------------------------ |
| ![Presentation](docs/screenshots/presentation.png) | ![Export menu](docs/screenshots/export-menu.png) |

**Boards and sharing.** Keep several boards per project and switch between them from the header. _Share_ shows
the network URL for other devices and creates a shared room; anyone with the link edits live, or watches with
the view-only link.

| Board switcher                                         | Share dialog                                       |
| ------------------------------------------------------ | -------------------------------------------------- |
| ![Board switcher](docs/screenshots/board-switcher.png) | ![Share dialog](docs/screenshots/share-dialog.png) |

**Keyboard shortcuts.** Press `?` for the full list.

![Keyboard shortcuts](docs/screenshots/shortcuts.png)

**Phones and small windows.** The header wraps to two rows and the labels collapse to icons.

<img src="docs/screenshots/phone-board.png" alt="Whiteboard at phone width" width="260">

### Workspace: Docs, Tasks, Meeting notes

The header switches between the whiteboard and the workspace pages of the current project.

**Docs.** Markdown documents with write, split and preview modes, a formatting toolbar and file attachments.
Start blank or from a template (technical design, RFC, ADR, PRD, runbook, postmortem…).

| Doc templates                                         | Editing a doc                     |
| ----------------------------------------------------- | --------------------------------- |
| ![Doc templates](docs/screenshots/docs-templates.png) | ![Doc](docs/screenshots/docs.png) |

**Tasks.** A board with To do, In progress, In review and Done columns; drag cards between them. A task has a
status, a Markdown description, acceptance criteria and attachments.

| Task board                           | Task detail                                      |
| ------------------------------------ | ------------------------------------------------ |
| ![Tasks](docs/screenshots/tasks.png) | ![Task detail](docs/screenshots/task-detail.png) |

**Meeting notes.** Markdown notes with templates for general meetings, standups, sprint planning,
retrospectives, 1:1s, client meetings and project kickoffs.

![Meeting notes](docs/screenshots/meetings.png)

## Requirements

- PHP 8.3+ with `pdo_pgsql`
- Composer 2
- Node 22 and pnpm
- PostgreSQL 15+

## Setup

```sh
cp .env.example .env              # then set DB_USERNAME / DB_PASSWORD
createdb laravel_drawing_apps
composer setup                    # composer install, key, migrate, pnpm install, build
php artisan reverb:install        # writes the REVERB_* keys into .env
```

For the test suite, also create `laravel_drawing_apps_test` (see `phpunit.xml`).

## Develop

```sh
composer dev
```

This runs the app server (http://localhost:8000), Reverb (live rooms, port 8080), the queue worker,
logs and Vite. The app server loads `php/flowboard.ini`, which allows request bodies large enough for boards
with embedded images and synced workspaces.

To open share links from another device on your network, start the server with `--host=0.0.0.0`;
the board connects to Reverb on whatever host it was loaded from.

## Checks

```sh
composer test        # Pint, PHPStan (level 7), PHPUnit
pnpm test            # Vitest: the whiteboard's geometry, ops, Mermaid, text diagrams…
pnpm run check       # format, lint (type-aware), types
```

## How it fits together

| Path                                  | What                                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `resources/js/features/flowboard/`    | The whiteboard and workspace UI (canvas, toolbar, templates, Mermaid / text diagram import, docs, tasks) |
| `resources/js/pages/flowboard/`       | Inertia pages: `board` (`/`, `/r/{code}`, `/s/{token}`) and `workspace` (`/docs`, `/tasks`, `/meetings`) |
| `resources/js/pages/auth`, `settings` | Account pages (Laravel starter kit, Fortify)                                                             |
| `routes/api.php`                      | JSON API for the whiteboard, session-authenticated                                                       |
| `app/Services/AccountSync`            | Signed-in workspace sync: sanitize, store normalized, read back                                          |
| `app/Services/Rooms`                  | Rooms: create, join, ops, link rotation, access grants, broadcasting                                     |
| `app/Support/Flowboard`               | Limits, element validation, JSON and timestamp helpers shared by both                                    |

**Local-first sync.** The browser keeps the workspace in localStorage and merges it with the account
(`GET/PUT /api/account/data`, optimistic version check, 409 hands back the newer copy). The server stores it in
normalized tables (`projects`, `boards`, `board_elements`, `templates`, `documents`, `tasks`, `task_criteria`,
`attachments`, `user_files`, `account_sync_states`) and writes only what changed. Element payloads are `json`, not
`jsonb`: the client compares serialized copies, so key order must survive.

**Rooms.** Opening a room link grants that role (editor or viewer) to the browser session; rotating a link
revokes every grant made with the old one. Editors post ops in batches (`POST /api/rooms/{id}/ops`); the server
applies them in order and broadcasts them on the presence channel `room.{id}`. Batches too large for a WebSocket
frame (embedded images) are fetched by version instead.

**Pages and styles.** The whiteboard pages use their own stylesheet (`features/flowboard/styles`); the account
pages use Tailwind. Moving between the two is a full page load, so the styles never mix.
