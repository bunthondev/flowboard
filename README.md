# Flowboard

A whiteboard and flowchart app with shared live rooms, plus Docs, Tasks and Meeting notes.
Laravel 13 + Inertia 3 (React 19, TypeScript) + PostgreSQL + Laravel Reverb.

It works without an account: everything is saved in the browser. Signed in, the workspace syncs to the
account across devices. Anyone with a room link can edit (`/r/{code}`) or watch (`/s/{token}`) live, guests included.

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
