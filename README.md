# Task Butler for Home Assistant

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=musilli-labs&repository=taskbutler-homeassistant&category=integration)
[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz)
[![Version](https://img.shields.io/badge/version-1.3.0-08b1d1.svg)](https://github.com/musilli-labs/taskbutler-homeassistant/releases)

> **Beta notice:** This integration is currently in **beta** and requires the **Task Butler Android beta app** (with a signed-in Google account).

Connect your **Task Butler** shopping and to-do lists seamlessly with Home Assistant — featuring true **two-way sync**, **3 built-in dashboard cards**, **sensors**, **binary sensors**, **action buttons**, **calendar integration**, and **live bus events** for automations.

Protected areas/folders in Task Butler are never shared with Home Assistant for privacy reasons.

---

## Features

- **Two-way to-do lists (`todo.*`):** View, create, edit, check off/reopen, set due dates & descriptions, and delete items — with instant optimistic updates even when your phone is locked or offline.
- **3 built-in dashboard cards** (auto-registered, native Home Assistant card border & theme support):
  - **Task Butler: Multi-Listen Tabs** (`custom:taskbutler-tabs-card`) — switch between multiple lists with a progress ring & quick-add bar
  - **Task Butler: Split-Dashboard** (`custom:taskbutler-split-card`) — responsive two-column view with list sidebar, search & A–Z sorting
  - **Task Butler: Hero-Banner** (`custom:taskbutler-hero-card`) — Indigo-to-Cyan hero header with overlapping task sheet & floating `+` button
  - **Inline quantity steppers (`− 1 +`)** built into all 3 cards
- **Clean device grouping:** One **Task Butler** hub device plus one device per shared list.
- **Sensors (`sensor.*`):** Open tasks (total), completed (total), progress (%), due today, overdue, next due task, plus per-list *open* & *progress %*.
- **Binary sensors (`binary_sensor.*`):** Overdue tasks present (total) and open items present (per list).
- **Action buttons (`button.*`):** *Sync now* (hub) and *Clear completed* (per list).
- **Calendar (`calendar.*`):** All open tasks with due dates appear automatically in your Home Assistant calendar.
- **Service:** `taskbutler.clear_completed` (clear one list or all lists).
- **Live events:** `taskbutler_item_added`, `taskbutler_item_completed`, `taskbutler_item_removed`.
- **Options flow & re-auth:** Adjustable polling interval (`15 s` to `5 min`) directly in the UI, plus clean token re-authentication if a token is revoked.

---

## Installation via HACS (Custom Repository)

1. Click the **Open your Home Assistant instance** badge above — **or** open **HACS → `⋮` → Custom repositories** manually.
2. Repository URL: `https://github.com/musilli-labs/taskbutler-homeassistant`
3. Category: **`Integration`** → **Add**.
4. Search for **Task Butler** → **Download** *(enable pre-releases if needed)* → **Restart Home Assistant**.

## Manual Installation

1. Copy `custom_components/taskbutler` to `/config/custom_components/taskbutler/`.
2. Restart **Home Assistant**.

---

## Setup

1. Open the **Task Butler** app: **Settings → Home Assistant** *(Google sign-in required)*.
2. Enable **Home Assistant integration**.
3. Under **Shared lists**, select the lists you want to expose.
4. Tap **Create access token** and copy it *(shown once; stored server-side only as a SHA-256 hash)*.
5. In Home Assistant: **Settings → Devices & Services → Add Integration → "Task Butler"** → paste the API token *(leave the API base URL as default)* → **Submit**.

---

## Privacy

See the [Task Butler Privacy Policy](https://musilli-labs.de/privacy-task-butler.html).

## License

MIT © 2026 Marco Daniel Musilli ([Musilli Labs](https://musilli-labs.de))
