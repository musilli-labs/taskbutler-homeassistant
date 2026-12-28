/* Task Butler Custom Lovelace Cards (Multi-Listen Tabs & Hero-Banner)
 * Zero-dependency Web Components using native Home Assistant theme variables
 * so card borders and surfaces blend seamlessly into any HA dashboard.
 */

(function () {
  "use strict";

  const CARD_VERSION = "1.3.0";

  const BUTLER_SVG = `
    <svg viewBox="0 0 36 44" width="22" height="22" aria-hidden="true">
      <rect x="2" y="2" width="32" height="40" rx="8" fill="#ffffff"/>
      <polygon points="9,10 18,14 9,18" fill="#2c2f7a"/>
      <polygon points="27,10 18,14 27,18" fill="#2c2f7a"/>
      <circle cx="18" cy="14" r="3" fill="#08b1d1"/>
      <path d="M10 27 L16 33 L26 22" fill="none" stroke="#4f46e5" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDueLabel(dueStr) {
    if (!dueStr) return "";
    const parsed = new Date(dueStr.length === 10 ? dueStr + "T12:00:00" : dueStr);
    if (Number.isNaN(parsed.getTime())) return dueStr;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const target = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
    const diffDays = Math.round((target - today) / 86400000);
    if (diffDays === 0) return "Heute";
    if (diffDays === 1) return "Morgen";
    if (diffDays === -1) return "Gestern";
    return parsed.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  }

  function isOverdue(dueStr) {
    if (!dueStr) return false;
    const parsed = new Date(dueStr.length === 10 ? dueStr + "T23:59:59" : dueStr);
    if (Number.isNaN(parsed.getTime())) return false;
    return parsed.getTime() < Date.now();
  }

  function parseItemQuantity(summary) {
    const raw = String(summary || "").trim();
    const trailMatch = /^(.*?)\s*\((\d+)\)\s*$/.exec(raw);
    if (trailMatch && trailMatch[1].trim()) {
      const q = parseInt(trailMatch[2], 10);
      return { base: trailMatch[1].trim(), qty: q > 0 ? q : 1, explicit: true };
    }
    const leadMatch = /^(\d+)\s*[x×]\s+(.+)$/i.exec(raw);
    if (leadMatch && leadMatch[2].trim()) {
      const q = parseInt(leadMatch[1], 10);
      return { base: leadMatch[2].trim(), qty: q > 0 ? q : 1, explicit: true };
    }
    return { base: raw, qty: 1, explicit: false };
  }

  function formatItemWithQuantity(baseTitle, qty) {
    const safeQty = Math.max(1, Math.min(99, qty));
    return safeQty <= 1 ? baseTitle : `${baseTitle} (${safeQty})`;
  }

  function getTodoEntities(hass, configured) {
    if (Array.isArray(configured) && configured.length > 0) {
      return configured.filter((e) => typeof e === "string" && e.startsWith("todo.") && hass?.states?.[e]);
    }
    if (!hass?.states) return [];
    const all = Object.keys(hass.states).filter((k) => k.startsWith("todo."));
    // Prefer Task Butler entities when auto-discovering
    const tb = all.filter((k) => {
      const ent = hass.entities?.[k];
      return ent?.platform === "taskbutler";
    });
    return (tb.length > 0 ? tb : all).sort((a, b) => {
      const na = hass.states[a]?.attributes?.friendly_name || a;
      const nb = hass.states[b]?.attributes?.friendly_name || b;
      return na.localeCompare(nb, "de");
    });
  }

  const SHARED_STYLES = `
    :host {
      display: block;
    }
    ha-card {
      background: var(--ha-card-background, var(--card-background-color, #1c1c1e));
      border-radius: var(--ha-card-border-radius, 16px);
      border-width: var(--ha-card-border-width, 1px);
      border-style: solid;
      border-color: var(--ha-card-border-color, var(--divider-color, rgba(148, 163, 184, 0.2)));
      box-shadow: var(--ha-card-box-shadow, none);
      color: var(--primary-text-color, #f1f5f9);
      overflow: hidden;
      font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif));
    }
    .icon-badge {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      background: linear-gradient(135deg, #434790 0%, #08b1d1 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .icon-badge svg {
      width: 17px;
      height: 21px;
    }
    .task-list {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .task-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border-radius: 10px;
      transition: background 0.15s ease;
    }
    .task-row:hover {
      background: var(--secondary-background-color, rgba(148, 163, 184, 0.08));
    }
    .check-btn {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid var(--divider-color, #64748b);
      background: transparent;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 0;
      color: #fff;
      transition: all 0.15s ease;
    }
    .check-btn:hover {
      border-color: var(--primary-color, #08b1d1);
    }
    .check-btn.done {
      background: var(--primary-color, #08b1d1);
      border-color: var(--primary-color, #08b1d1);
    }
    .task-content {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .task-title {
      font-size: 14px;
      line-height: 1.3;
      color: var(--primary-text-color, #f1f5f9);
      word-break: break-word;
    }
    .task-title.done {
      text-decoration: line-through;
      color: var(--secondary-text-color, #94a3b8);
    }
    .task-desc {
      font-size: 11.5px;
      color: var(--secondary-text-color, #94a3b8);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .due-pill {
      font-size: 11px;
      font-weight: 500;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--secondary-background-color, rgba(148, 163, 184, 0.14));
      color: var(--secondary-text-color, #cbd5e1);
      flex-shrink: 0;
    }
    .due-pill.overdue {
      color: var(--error-color, #ef4444);
      background: rgba(239, 68, 68, 0.12);
    }
    .del-btn {
      width: 26px;
      height: 26px;
      border-radius: 8px;
      border: none;
      background: transparent;
      color: var(--secondary-text-color, #94a3b8);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.45;
      transition: all 0.15s ease;
      padding: 0;
      flex-shrink: 0;
    }
    .task-row:hover .del-btn,
    .del-btn:focus {
      opacity: 1;
    }
    .del-btn:hover {
      color: var(--error-color, #ef4444);
      background: rgba(239, 68, 68, 0.12);
    }
    .empty-state {
      text-align: center;
      padding: 20px 12px;
      font-size: 13px;
      color: var(--secondary-text-color, #94a3b8);
    }
    .completed-toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      border: none;
      background: transparent;
      color: var(--secondary-text-color, #94a3b8);
      font-size: 12px;
      font-weight: 500;
      padding: 8px 10px 4px;
      cursor: pointer;
      margin-top: 4px;
      border-top: 1px solid var(--divider-color, rgba(148, 163, 184, 0.16));
    }
    .completed-toggle:hover {
      color: var(--primary-text-color, #f1f5f9);
    }
    .add-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 10px;
      padding: 4px 6px 4px 12px;
      border-radius: 12px;
      background: var(--secondary-background-color, rgba(148, 163, 184, 0.1));
      border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.18));
    }
    .add-bar:focus-within {
      border-color: var(--primary-color, #08b1d1);
    }
    .add-input {
      flex: 1;
      border: none;
      background: transparent;
      color: var(--primary-text-color, #f1f5f9);
      font-size: 13.5px;
      outline: none;
      padding: 6px 0;
      min-width: 0;
    }
    .add-input::placeholder {
      color: var(--secondary-text-color, #94a3b8);
    }
    .add-submit {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      border: none;
      background: var(--primary-color, #08b1d1);
      color: var(--text-primary-color, #ffffff);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: opacity 0.15s ease;
    }
    .add-submit:hover {
      opacity: 0.9;
    }
    .qty-stepper {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 1px 3px;
      border-radius: 999px;
      background: var(--secondary-background-color, rgba(148, 163, 184, 0.12));
      border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.2));
      flex-shrink: 0;
      opacity: 0;
      transition: opacity 0.15s ease;
    }
    .qty-stepper.has-qty,
    .task-row:hover .qty-stepper,
    .qty-stepper:focus-within {
      opacity: 1;
    }
    .qty-btn {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: none;
      background: transparent;
      color: var(--primary-text-color, #f1f5f9);
      font-size: 13px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
    }
    .qty-btn:hover {
      background: var(--divider-color, rgba(148, 163, 184, 0.25));
    }
    .qty-val {
      min-width: 14px;
      text-align: center;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--primary-text-color, #f1f5f9);
    }
    .error-banner {
      margin: 8px 0 0;
      padding: 7px 10px;
      border-radius: 8px;
      font-size: 12px;
      background: rgba(239, 68, 68, 0.12);
      color: var(--error-color, #ef4444);
    }
  `;

  // Shared base class for fetching & mutating todo items
  class TaskButlerBaseCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._itemsByEntity = {};
      this._lastFetchByEntity = {};
      this._showCompleted = false;
      this._error = "";
    }

    set hass(hass) {
      const prevHass = this._hass;
      this._hass = hass;
      if (!prevHass) {
        this._refreshAll(true);
      } else {
        // Refresh when a watched entity's state/counter changed
        const watched = this._getWatchedEntities();
        let shouldRefresh = false;
        for (const eid of watched) {
          const oldState = prevHass.states?.[eid];
          const newState = hass.states?.[eid];
          if (
            oldState?.state !== newState?.state ||
            oldState?.last_updated !== newState?.last_updated
          ) {
            shouldRefresh = true;
            break;
          }
        }
        if (shouldRefresh) {
          this._refreshAll(false);
        }
      }
      this._render();
    }

    _getWatchedEntities() {
      return [];
    }

    async _fetchItems(entityId, force = false) {
      if (!this._hass || !entityId) return;
      const now = Date.now();
      if (!force && now - (this._lastFetchByEntity[entityId] || 0) < 2000) return;
      this._lastFetchByEntity[entityId] = now;
      try {
        const res = await this._hass.callWS({
          type: "todo/item/list",
          entity_id: entityId,
        });
        this._itemsByEntity[entityId] = Array.isArray(res?.items) ? res.items : [];
        this._error = "";
      } catch (err) {
        this._error = err?.message || "Liste konnte nicht geladen werden.";
      }
      this._render();
    }

    async _refreshAll(force = false) {
      const list = this._getWatchedEntities();
      await Promise.all(list.map((eid) => this._fetchItems(eid, force)));
    }

    async _addItem(entityId, summary) {
      const text = (summary || "").trim();
      if (!text || !this._hass || !entityId) return;
      try {
        await this._hass.callService("todo", "add_item", {
          entity_id: entityId,
          item: text,
        });
        await this._fetchItems(entityId, true);
      } catch (err) {
        this._error = err?.message || "Konnte Aufgabe nicht hinzufügen.";
        this._render();
      }
    }

    async _toggleItem(entityId, item) {
      if (!this._hass || !entityId || !item?.uid) return;
      const nextStatus = item.status === "completed" ? "needs_action" : "completed";
      try {
        await this._hass.callService("todo", "update_item", {
          entity_id: entityId,
          item: item.uid,
          status: nextStatus,
        });
        await this._fetchItems(entityId, true);
      } catch (err) {
        this._error = err?.message || "Status konnte nicht geändert werden.";
        this._render();
      }
    }

    async _deleteItem(entityId, item) {
      if (!this._hass || !entityId || !item?.uid) return;
      try {
        await this._hass.callService("todo", "remove_item", {
          entity_id: entityId,
          item: item.uid,
        });
        await this._fetchItems(entityId, true);
      } catch (err) {
        this._error = err?.message || "Konnte Aufgabe nicht löschen.";
        this._render();
      }
    }

    async _adjustQuantity(entityId, item, delta) {
      if (!this._hass || !entityId || !item?.uid) return;
      const parsed = parseItemQuantity(item.summary);
      const nextQty = Math.max(1, Math.min(99, parsed.qty + delta));
      if (nextQty === parsed.qty && parsed.explicit === (nextQty > 1)) return;
      const nextTitle = formatItemWithQuantity(parsed.base, nextQty);
      try {
        await this._hass.callService("todo", "update_item", {
          entity_id: entityId,
          item: item.uid,
          rename: nextTitle,
        });
        await this._fetchItems(entityId, true);
      } catch (err) {
        this._error = err?.message || "Menge konnte nicht geändert werden.";
        this._render();
      }
    }

    _renderTaskRow(item) {
      const done = item.status === "completed";
      const dueLabel = formatDueLabel(item.due);
      const overdue = !done && isOverdue(item.due);
      const parsed = parseItemQuantity(item.summary);
      const stepperHtml = !done
        ? `<div class="qty-stepper ${parsed.explicit && parsed.qty > 1 ? "has-qty" : ""}">
             <button class="qty-btn" data-action="qty-dec" title="Menge verringern">−</button>
             <span class="qty-val">${parsed.qty}</span>
             <button class="qty-btn" data-action="qty-inc" title="Menge erhöhen">+</button>
           </div>`
        : "";
      return `
        <div class="task-row" data-uid="${escapeHtml(item.uid)}">
          <button class="check-btn ${done ? "done" : ""}" data-action="toggle" title="${done ? "Wieder öffnen" : "Erledigen"}">
            ${done ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>` : ""}
          </button>
          <div class="task-content">
            <div class="task-title ${done ? "done" : ""}">${escapeHtml(parsed.base || item.summary || "")}</div>
            ${item.description ? `<div class="task-desc">${escapeHtml(item.description)}</div>` : ""}
          </div>
          ${dueLabel ? `<span class="due-pill ${overdue ? "overdue" : ""}">${escapeHtml(dueLabel)}</span>` : ""}
          ${stepperHtml}
          <button class="del-btn" data-action="delete" title="Löschen">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6M14 11v6"/>
            </svg>
          </button>
        </div>
      `;
    }

    _bindRowEvents(root, entityId, items) {
      root.querySelectorAll(".task-row").forEach((row) => {
        const uid = row.getAttribute("data-uid");
        const item = items.find((i) => String(i.uid) === String(uid));
        if (!item) return;
        const toggleBtn = row.querySelector('[data-action="toggle"]');
        const delBtn = row.querySelector('[data-action="delete"]');
        const decBtn = row.querySelector('[data-action="qty-dec"]');
        const incBtn = row.querySelector('[data-action="qty-inc"]');
        if (toggleBtn) toggleBtn.addEventListener("click", () => this._toggleItem(entityId, item));
        if (delBtn) delBtn.addEventListener("click", () => this._deleteItem(entityId, item));
        if (decBtn) decBtn.addEventListener("click", () => this._adjustQuantity(entityId, item, -1));
        if (incBtn) incBtn.addEventListener("click", () => this._adjustQuantity(entityId, item, 1));
      });
    }
  }

  // =====================================================================
  // CARD 1: Task Butler Multi-Listen Tabs (Konzept 3, native HA look)
  // =====================================================================
  class TaskButlerTabsCard extends TaskButlerBaseCard {
    constructor() {
      super();
      this._activeEntity = null;
    }

    static getConfigElement() {
      return document.createElement("taskbutler-tabs-card-editor");
    }

    static getStubConfig() {
      return {
        title: "Task Butler",
        entities: [],
        show_completed: true,
      };
    }

    setConfig(config) {
      this._config = {
        title: "Task Butler",
        entities: [],
        show_completed: true,
        ...config,
      };
      this._activeEntity = null;
      if (this._hass) {
        this._refreshAll(true);
        this._render();
      }
    }

    _getWatchedEntities() {
      return getTodoEntities(this._hass, this._config.entities);
    }

    getCardSize() {
      return 5;
    }

    _render() {
      if (!this.shadowRoot) return;
      const entities = this._getWatchedEntities();
      if (!this._activeEntity || !entities.includes(this._activeEntity)) {
        this._activeEntity = entities[0] || null;
      }

      const activeItems = this._activeEntity ? (this._itemsByEntity[this._activeEntity] || []) : [];
      const openItems = activeItems.filter((i) => i.status !== "completed");
      const doneItems = activeItems.filter((i) => i.status === "completed");
      const total = activeItems.length;
      const pct = total > 0 ? Math.round((doneItems.length / total) * 100) : 0;

      const radius = 15;
      const circ = 2 * Math.PI * radius;
      const offset = circ - (pct / 100) * circ;

      const tabsHtml = entities
        .map((eid) => {
          const name = this._hass?.states?.[eid]?.attributes?.friendly_name || eid.replace("todo.", "");
          const isActive = eid === this._activeEntity;
          return `<button class="tab-pill ${isActive ? "active" : ""}" data-entity="${escapeHtml(eid)}">${escapeHtml(name)}</button>`;
        })
        .join("");

      const activeInputVal = this.shadowRoot.querySelector(".add-input")?.value || "";
      const hadFocus = this.shadowRoot.activeElement?.classList?.contains("add-input");

      this.shadowRoot.innerHTML = `
        <style>
          ${SHARED_STYLES}
          .wrap {
            padding: 16px;
          }
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 12px;
          }
          .brand {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
          }
          .title {
            font-size: 16px;
            font-weight: 600;
            color: var(--primary-text-color, #f1f5f9);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .subtitle {
            font-size: 11.5px;
            color: var(--secondary-text-color, #94a3b8);
          }
          .ring-wrap {
            position: relative;
            width: 38px;
            height: 38px;
            flex-shrink: 0;
          }
          .ring-wrap svg {
            transform: rotate(-90deg);
          }
          .ring-label {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            font-weight: 600;
            color: var(--primary-text-color, #f1f5f9);
          }
          .tabs {
            display: flex;
            gap: 6px;
            overflow-x: auto;
            padding-bottom: 4px;
            margin-bottom: 10px;
            scrollbar-width: none;
          }
          .tabs::-webkit-scrollbar { display: none; }
          .tab-pill {
            border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.2));
            background: var(--secondary-background-color, rgba(148, 163, 184, 0.08));
            color: var(--secondary-text-color, #94a3b8);
            border-radius: 999px;
            padding: 5px 12px;
            font-size: 12px;
            font-weight: 500;
            white-space: nowrap;
            cursor: pointer;
            transition: all 0.15s ease;
          }
          .tab-pill:hover {
            color: var(--primary-text-color, #f1f5f9);
          }
          .tab-pill.active {
            background: var(--primary-color, #08b1d1);
            border-color: var(--primary-color, #08b1d1);
            color: var(--text-primary-color, #ffffff);
          }
        </style>
        <ha-card>
          <div class="wrap">
            <div class="header">
              <div class="brand">
                <div class="icon-badge">${BUTLER_SVG}</div>
                <div>
                  <div class="title">${escapeHtml(this._config.title || "Task Butler")}</div>
                  <div class="subtitle">${openItems.length} offen · ${doneItems.length} erledigt</div>
                </div>
              </div>
              <div class="ring-wrap" title="${pct}% erledigt">
                <svg width="38" height="38" viewBox="0 0 38 38">
                  <circle cx="19" cy="19" r="${radius}" fill="none" stroke="var(--divider-color, rgba(148,163,184,0.22))" stroke-width="3.2"/>
                  <circle cx="19" cy="19" r="${radius}" fill="none" stroke="var(--primary-color, #08b1d1)" stroke-width="3.2"
                    stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"/>
                </svg>
                <div class="ring-label">${pct}%</div>
              </div>
            </div>

            ${entities.length > 0 ? `<div class="tabs">${tabsHtml}</div>` : ""}

            ${!this._activeEntity
              ? `<div class="empty-state">Keine To-Do-Liste gefunden. Bitte in den Karten-Einstellungen Listen auswählen.</div>`
              : `
                <div class="task-list">
                  ${openItems.length > 0
                    ? openItems.map((i) => this._renderTaskRow(i)).join("")
                    : `<div class="empty-state">Alles erledigt!</div>`}
                </div>

                ${this._config.show_completed && doneItems.length > 0
                  ? `
                    <button class="completed-toggle" data-action="toggle-completed">
                      <span>Erledigt (${doneItems.length})</span>
                      <span>${this._showCompleted ? "▲" : "▼"}</span>
                    </button>
                    ${this._showCompleted ? `<div class="task-list">${doneItems.map((i) => this._renderTaskRow(i)).join("")}</div>` : ""}
                  `
                  : ""}

                <form class="add-bar">
                  <input class="add-input" type="text" placeholder="Neue Aufgabe hinzufügen …" value="${escapeHtml(activeInputVal)}" />
                  <button class="add-submit" type="submit" title="Hinzufügen">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                </form>
              `
            }
            ${this._error ? `<div class="error-banner">${escapeHtml(this._error)}</div>` : ""}
          </div>
        </ha-card>
      `;

      this.shadowRoot.querySelectorAll(".tab-pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          const eid = btn.getAttribute("data-entity");
          if (eid && eid !== this._activeEntity) {
            this._activeEntity = eid;
            this._fetchItems(eid, false);
            this._render();
          }
        });
      });

      const compBtn = this.shadowRoot.querySelector('[data-action="toggle-completed"]');
      if (compBtn) {
        compBtn.addEventListener("click", () => {
          this._showCompleted = !this._showCompleted;
          this._render();
        });
      }

      if (this._activeEntity) {
        this._bindRowEvents(this.shadowRoot, this._activeEntity, activeItems);
      }

      const form = this.shadowRoot.querySelector(".add-bar");
      const input = this.shadowRoot.querySelector(".add-input");
      if (form && input && this._activeEntity) {
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const val = input.value;
          input.value = "";
          this._addItem(this._activeEntity, val);
        });
        if (hadFocus) input.focus();
      }
    }
  }

  // =====================================================================
  // CARD 2: Task Butler Hero-Banner (Konzept 5, native HA card border)
  // =====================================================================
  class TaskButlerHeroCard extends TaskButlerBaseCard {
    constructor() {
      super();
      this._showAddInput = false;
    }

    static getConfigElement() {
      return document.createElement("taskbutler-hero-card-editor");
    }

    static getStubConfig() {
      return {
        entity: "",
        title: "",
        show_completed: true,
      };
    }

    setConfig(config) {
      this._config = {
        entity: "",
        title: "",
        show_completed: true,
        ...config,
      };
      if (this._hass) {
        this._refreshAll(true);
        this._render();
      }
    }

    _resolveEntity() {
      if (this._config.entity && this._hass?.states?.[this._config.entity]) {
        return this._config.entity;
      }
      const list = getTodoEntities(this._hass, []);
      return list[0] || "";
    }

    _getWatchedEntities() {
      const e = this._resolveEntity();
      return e ? [e] : [];
    }

    getCardSize() {
      return 5;
    }

    _render() {
      if (!this.shadowRoot) return;
      const entityId = this._resolveEntity();
      const friendlyName = entityId
        ? (this._hass?.states?.[entityId]?.attributes?.friendly_name || entityId.replace("todo.", ""))
        : "Task Butler";
      const displayTitle = this._config.title || friendlyName;

      const items = entityId ? (this._itemsByEntity[entityId] || []) : [];
      const openItems = items.filter((i) => i.status !== "completed");
      const doneItems = items.filter((i) => i.status === "completed");
      const total = items.length;
      const pct = total > 0 ? Math.round((doneItems.length / total) * 100) : 0;

      const activeInputVal = this.shadowRoot.querySelector(".add-input")?.value || "";
      const hadFocus = this.shadowRoot.activeElement?.classList?.contains("add-input");

      this.shadowRoot.innerHTML = `
        <style>
          ${SHARED_STYLES}
          .hero {
            background: linear-gradient(135deg, #434790 0%, #08b1d1 100%);
            padding: 18px 18px 28px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            color: #ffffff;
          }
          .hero-left {
            display: flex;
            align-items: center;
            gap: 12px;
            min-width: 0;
          }
          .hero-icon {
            width: 38px;
            height: 44px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            filter: drop-shadow(0 3px 8px rgba(0, 0, 0, 0.25));
          }
          .hero-icon svg {
            width: 32px;
            height: 40px;
          }
          .hero-title {
            font-size: 19px;
            font-weight: 700;
            line-height: 1.2;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .hero-sub {
            font-size: 12px;
            opacity: 0.88;
            margin-top: 2px;
          }
          .pct-pill {
            background: rgba(255, 255, 255, 0.2);
            border: 1px solid rgba(255, 255, 255, 0.3);
            color: #ffffff;
            border-radius: 999px;
            padding: 5px 12px;
            font-size: 12.5px;
            font-weight: 700;
            flex-shrink: 0;
            backdrop-filter: blur(6px);
          }
          .sheet {
            position: relative;
            margin-top: -14px;
            border-top-left-radius: 16px;
            border-top-right-radius: 16px;
            background: var(--ha-card-background, var(--card-background-color, #1c1c1e));
            padding: 14px 14px 16px;
          }
          .sheet-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-top: 8px;
            gap: 10px;
          }
          .fab {
            width: 38px;
            height: 38px;
            border-radius: 50%;
            border: none;
            background: var(--primary-color, #08b1d1);
            color: var(--text-primary-color, #ffffff);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22);
            flex-shrink: 0;
            margin-left: auto;
            transition: transform 0.15s ease;
          }
          .fab:hover {
            transform: scale(1.06);
          }
        </style>
        <ha-card>
          <div class="hero">
            <div class="hero-left">
              <div class="hero-icon">${BUTLER_SVG}</div>
              <div>
                <div class="hero-title">${escapeHtml(displayTitle)}</div>
                <div class="hero-sub">Task Butler · ${doneItems.length} von ${total} erledigt</div>
              </div>
            </div>
            <div class="pct-pill">${pct}%</div>
          </div>

          <div class="sheet">
            ${!entityId
              ? `<div class="empty-state">Keine To-Do-Liste ausgewählt.</div>`
              : `
                <div class="task-list">
                  ${openItems.length > 0
                    ? openItems.map((i) => this._renderTaskRow(i)).join("")
                    : `<div class="empty-state">Alles erledigt!</div>`}
                </div>

                ${this._config.show_completed && doneItems.length > 0 && this._showCompleted
                  ? `<div class="task-list" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--divider-color, rgba(148,163,184,0.16));">${doneItems.map((i) => this._renderTaskRow(i)).join("")}</div>`
                  : ""}

                ${this._showAddInput
                  ? `
                    <form class="add-bar">
                      <input class="add-input" type="text" placeholder="Neuer Eintrag …" value="${escapeHtml(activeInputVal)}" />
                      <button class="add-submit" type="submit" title="Hinzufügen">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                      </button>
                    </form>
                  `
                  : ""}

                <div class="sheet-footer">
                  ${this._config.show_completed && doneItems.length > 0
                    ? `<button class="completed-toggle" data-action="toggle-completed" style="border-top:none;margin-top:0;padding:4px 6px;width:auto;">
                         <span>${doneItems.length} erledigte ${this._showCompleted ? "ausblenden ▲" : "anzeigen ▼"}</span>
                       </button>`
                    : `<span></span>`}
                  <button class="fab" data-action="toggle-add" title="Aufgabe hinzufügen">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </button>
                </div>
              `
            }
            ${this._error ? `<div class="error-banner">${escapeHtml(this._error)}</div>` : ""}
          </div>
        </ha-card>
      `;

      if (entityId) {
        this._bindRowEvents(this.shadowRoot, entityId, items);
      }

      const compBtn = this.shadowRoot.querySelector('[data-action="toggle-completed"]');
      if (compBtn) {
        compBtn.addEventListener("click", () => {
          this._showCompleted = !this._showCompleted;
          this._render();
        });
      }

      const fab = this.shadowRoot.querySelector('[data-action="toggle-add"]');
      if (fab) {
        fab.addEventListener("click", () => {
          this._showAddInput = !this._showAddInput;
          this._render();
          if (this._showAddInput) {
            setTimeout(() => this.shadowRoot.querySelector(".add-input")?.focus(), 0);
          }
        });
      }

      const form = this.shadowRoot.querySelector(".add-bar");
      const input = this.shadowRoot.querySelector(".add-input");
      if (form && input && entityId) {
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const val = input.value;
          input.value = "";
          this._addItem(entityId, val);
        });
        if (hadFocus) input.focus();
      }
    }
  }

  // =====================================================================
  // Simple Visual Editors for both cards
  // =====================================================================
  function createEditorStyles() {
    return `
      .editor { display: flex; flex-direction: column; gap: 12px; padding: 8px 0; }
      label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--primary-text-color); }
      input[type="text"], select {
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #475569);
        background: var(--card-background-color, #1e293b);
        color: var(--primary-text-color, #f1f5f9);
        font-size: 14px;
      }
      .check-row { flex-direction: row; align-items: center; gap: 8px; cursor: pointer; }
      .entity-checks { display: flex; flex-direction: column; gap: 6px; padding: 8px; border-radius: 8px; border: 1px solid var(--divider-color, #475569); }
      .hint { font-size: 11.5px; color: var(--secondary-text-color, #94a3b8); }
    `;
  }

  class TaskButlerTabsCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }
    setConfig(config) {
      this._config = { ...config };
      this._render();
    }
    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.innerHTML) this._render();
    }
    _emit() {
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
    }
    _render() {
      const allTodo = getTodoEntities(this._hass, []);
      const selected = Array.isArray(this._config.entities) ? this._config.entities : [];
      this.shadowRoot.innerHTML = `
        <style>${createEditorStyles()}</style>
        <div class="editor">
          <label>
            <span>Titel</span>
            <input type="text" id="title" value="${escapeHtml(this._config.title || "Task Butler")}" />
          </label>
          <div>
            <div style="font-size:13px;margin-bottom:4px;">Listen-Tabs (leer = automatisch alle Task-Butler-Listen)</div>
            <div class="entity-checks">
              ${allTodo.length === 0
                ? `<span class="hint">Keine To-Do-Entitäten gefunden.</span>`
                : allTodo.map((eid) => {
                    const name = this._hass?.states?.[eid]?.attributes?.friendly_name || eid;
                    return `<label class="check-row"><input type="checkbox" data-eid="${escapeHtml(eid)}" ${selected.includes(eid) ? "checked" : ""}/><span>${escapeHtml(name)}</span></label>`;
                  }).join("")}
            </div>
          </div>
          <label class="check-row">
            <input type="checkbox" id="show_completed" ${this._config.show_completed !== false ? "checked" : ""}/>
            <span>Erledigte Aufgaben anzeigen (einklappbar)</span>
          </label>
        </div>
      `;
      this.shadowRoot.getElementById("title")?.addEventListener("input", (e) => {
        this._config = { ...this._config, title: e.target.value };
        this._emit();
      });
      this.shadowRoot.getElementById("show_completed")?.addEventListener("change", (e) => {
        this._config = { ...this._config, show_completed: e.target.checked };
        this._emit();
      });
      this.shadowRoot.querySelectorAll("input[data-eid]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const next = Array.from(this.shadowRoot.querySelectorAll("input[data-eid]:checked")).map((el) => el.getAttribute("data-eid"));
          this._config = { ...this._config, entities: next };
          this._emit();
        });
      });
    }
  }

  class TaskButlerHeroCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }
    setConfig(config) {
      this._config = { ...config };
      this._render();
    }
    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.innerHTML) this._render();
    }
    _emit() {
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
    }
    _render() {
      const allTodo = getTodoEntities(this._hass, []);
      this.shadowRoot.innerHTML = `
        <style>${createEditorStyles()}</style>
        <div class="editor">
          <label>
            <span>To-Do-Liste</span>
            <select id="entity">
              <option value="">Automatisch wählen</option>
              ${allTodo.map((eid) => {
                const name = this._hass?.states?.[eid]?.attributes?.friendly_name || eid;
                return `<option value="${escapeHtml(eid)}" ${this._config.entity === eid ? "selected" : ""}>${escapeHtml(name)}</option>`;
              }).join("")}
            </select>
          </label>
          <label>
            <span>Eigener Titel (optional)</span>
            <input type="text" id="title" value="${escapeHtml(this._config.title || "")}" placeholder="Standard: Listenname" />
          </label>
          <label class="check-row">
            <input type="checkbox" id="show_completed" ${this._config.show_completed !== false ? "checked" : ""}/>
            <span>Erledigte Aufgaben anzeigen (einklappbar)</span>
          </label>
        </div>
      `;
      this.shadowRoot.getElementById("entity")?.addEventListener("change", (e) => {
        this._config = { ...this._config, entity: e.target.value };
        this._emit();
      });
      this.shadowRoot.getElementById("title")?.addEventListener("input", (e) => {
        this._config = { ...this._config, title: e.target.value };
        this._emit();
      });
      this.shadowRoot.getElementById("show_completed")?.addEventListener("change", (e) => {
        this._config = { ...this._config, show_completed: e.target.checked };
        this._emit();
      });
    }
  }

  // =====================================================================
  // CARD 3: Task Butler Split-Dashboard (Konzept 4, native HA look)
  // =====================================================================
  class TaskButlerSplitCard extends TaskButlerBaseCard {
    constructor() {
      super();
      this._activeEntity = null;
      this._searchQuery = "";
      this._showSearch = false;
      this._sortAlpha = false;
    }

    static getConfigElement() {
      return document.createElement("taskbutler-tabs-card-editor");
    }

    static getStubConfig() {
      return {
        title: "Task Butler",
        entities: [],
        show_completed: true,
      };
    }

    setConfig(config) {
      this._config = {
        title: "Task Butler",
        entities: [],
        show_completed: true,
        ...config,
      };
      this._activeEntity = null;
      if (this._hass) {
        this._refreshAll(true);
        this._render();
      }
    }

    _getWatchedEntities() {
      return getTodoEntities(this._hass, this._config.entities);
    }

    getCardSize() {
      return 6;
    }

    _render() {
      if (!this.shadowRoot) return;
      const entities = this._getWatchedEntities();
      if (!this._activeEntity || !entities.includes(this._activeEntity)) {
        this._activeEntity = entities[0] || null;
      }

      const activeItems = this._activeEntity ? (this._itemsByEntity[this._activeEntity] || []) : [];
      const query = this._searchQuery.trim().toLowerCase();
      const filterFn = (i) => {
        if (!query) return true;
        return (
          String(i.summary || "").toLowerCase().includes(query) ||
          String(i.description || "").toLowerCase().includes(query)
        );
      };
      const sortFn = (a, b) => {
        if (this._sortAlpha) {
          return String(a.summary || "").localeCompare(String(b.summary || ""), "de");
        }
        return 0;
      };

      const openItems = activeItems.filter((i) => i.status !== "completed" && filterFn(i)).sort(sortFn);
      const doneItems = activeItems.filter((i) => i.status === "completed" && filterFn(i)).sort(sortFn);

      // Compute overall progress across all watched lists
      let totalAll = 0;
      let doneAll = 0;
      for (const eid of entities) {
        const listItems = this._itemsByEntity[eid];
        if (Array.isArray(listItems)) {
          totalAll += listItems.length;
          doneAll += listItems.filter((i) => i.status === "completed").length;
        }
      }
      const overallPct = totalAll > 0 ? Math.round((doneAll / totalAll) * 100) : 0;

      const activeName = this._activeEntity
        ? (this._hass?.states?.[this._activeEntity]?.attributes?.friendly_name || this._activeEntity.replace("todo.", ""))
        : (this._config.title || "Task Butler");

      const sidebarListHtml = entities
        .map((eid) => {
          const name = this._hass?.states?.[eid]?.attributes?.friendly_name || eid.replace("todo.", "");
          const listItems = this._itemsByEntity[eid];
          const openCount = Array.isArray(listItems)
            ? listItems.filter((i) => i.status !== "completed").length
            : (parseInt(this._hass?.states?.[eid]?.state, 10) || 0);
          const isActive = eid === this._activeEntity;
          return `
            <button class="side-item ${isActive ? "active" : ""}" data-entity="${escapeHtml(eid)}">
              <span class="side-item-name">${escapeHtml(name)}</span>
              <span class="side-count ${isActive ? "active" : ""}">${openCount}</span>
            </button>
          `;
        })
        .join("");

      const activeInputVal = this.shadowRoot.querySelector(".add-input")?.value || "";
      const hadAddFocus = this.shadowRoot.activeElement?.classList?.contains("add-input");
      const hadSearchFocus = this.shadowRoot.activeElement?.classList?.contains("search-input");

      this.shadowRoot.innerHTML = `
        <style>
          ${SHARED_STYLES}
          .split {
            display: grid;
            grid-template-columns: minmax(150px, 32%) 1fr;
            min-height: 260px;
          }
          @media (max-width: 520px) {
            .split {
              grid-template-columns: 1fr;
            }
            .sidebar {
              border-right: none !important;
              border-bottom: 1px solid var(--divider-color, rgba(148, 163, 184, 0.2));
            }
          }
          .sidebar {
            padding: 14px;
            background: var(--secondary-background-color, rgba(148, 163, 184, 0.05));
            border-right: 1px solid var(--divider-color, rgba(148, 163, 184, 0.2));
            display: flex;
            flex-direction: column;
            gap: 12px;
          }
          .side-brand {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .side-brand-title {
            font-size: 14.5px;
            font-weight: 700;
            color: var(--primary-text-color, #f1f5f9);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .side-lists {
            display: flex;
            flex-direction: column;
            gap: 4px;
            flex: 1;
          }
          .side-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            width: 100%;
            border: 1px solid transparent;
            background: transparent;
            color: var(--secondary-text-color, #94a3b8);
            border-radius: 10px;
            padding: 8px 10px;
            font-size: 13px;
            font-weight: 500;
            cursor: pointer;
            text-align: left;
            transition: all 0.15s ease;
          }
          .side-item:hover {
            background: var(--ha-card-background, rgba(148, 163, 184, 0.1));
            color: var(--primary-text-color, #f1f5f9);
          }
          .side-item.active {
            background: var(--ha-card-background, rgba(8, 177, 209, 0.12));
            border-color: var(--divider-color, rgba(148, 163, 184, 0.25));
            color: var(--primary-text-color, #f1f5f9);
            font-weight: 600;
          }
          .side-item-name {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .side-count {
            font-size: 11px;
            font-weight: 600;
            padding: 1px 7px;
            border-radius: 999px;
            background: var(--divider-color, rgba(148, 163, 184, 0.2));
            color: var(--secondary-text-color, #94a3b8);
            flex-shrink: 0;
          }
          .side-count.active {
            background: var(--primary-color, #08b1d1);
            color: var(--text-primary-color, #ffffff);
          }
          .side-progress {
            padding-top: 10px;
            border-top: 1px solid var(--divider-color, rgba(148, 163, 184, 0.18));
            display: flex;
            flex-direction: column;
            gap: 6px;
          }
          .side-progress-label {
            display: flex;
            justify-content: space-between;
            font-size: 11px;
            color: var(--secondary-text-color, #94a3b8);
          }
          .progress-track {
            width: 100%;
            height: 6px;
            border-radius: 999px;
            background: var(--divider-color, rgba(148, 163, 184, 0.22));
            overflow: hidden;
          }
          .progress-fill {
            height: 100%;
            border-radius: 999px;
            background: var(--primary-color, #08b1d1);
            transition: width 0.25s ease;
          }
          .sync-row {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 10.5px;
            color: var(--secondary-text-color, #94a3b8);
          }
          .sync-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #22c55e;
            flex-shrink: 0;
          }
          .main {
            padding: 14px 16px;
            display: flex;
            flex-direction: column;
            min-width: 0;
          }
          .main-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 10px;
          }
          .main-title {
            font-size: 16.5px;
            font-weight: 600;
            color: var(--primary-text-color, #f1f5f9);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .main-actions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
          }
          .icon-btn {
            width: 30px;
            height: 30px;
            border-radius: 8px;
            border: 1px solid transparent;
            background: transparent;
            color: var(--secondary-text-color, #94a3b8);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            transition: all 0.15s ease;
          }
          .icon-btn:hover {
            background: var(--secondary-background-color, rgba(148, 163, 184, 0.12));
            color: var(--primary-text-color, #f1f5f9);
          }
          .icon-btn.active {
            color: var(--primary-color, #08b1d1);
            border-color: var(--divider-color, rgba(148, 163, 184, 0.25));
            background: var(--secondary-background-color, rgba(148, 163, 184, 0.12));
          }
          .search-bar {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-bottom: 8px;
            padding: 4px 10px;
            border-radius: 10px;
            background: var(--secondary-background-color, rgba(148, 163, 184, 0.1));
            border: 1px solid var(--divider-color, rgba(148, 163, 184, 0.2));
          }
          .search-input {
            flex: 1;
            border: none;
            background: transparent;
            color: var(--primary-text-color, #f1f5f9);
            font-size: 13px;
            outline: none;
            padding: 4px 0;
          }
        </style>
        <ha-card>
          <div class="split">
            <aside class="sidebar">
              <div class="side-brand">
                <div class="icon-badge">${BUTLER_SVG}</div>
                <div class="side-brand-title">${escapeHtml(this._config.title || "Task Butler")}</div>
              </div>
              <div class="side-lists">
                ${sidebarListHtml || `<span style="font-size:12px;color:var(--secondary-text-color);">Keine Listen</span>`}
              </div>
              <div class="side-progress">
                <div class="side-progress-label">
                  <span>Gesamt: ${doneAll}/${totalAll}</span>
                  <span>${overallPct}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${overallPct}%"></div>
                </div>
                <div class="sync-row">
                  <span class="sync-dot"></span>
                  <span>Synced</span>
                </div>
              </div>
            </aside>

            <section class="main">
              <div class="main-header">
                <div class="main-title">${escapeHtml(activeName)}</div>
                <div class="main-actions">
                  <button class="icon-btn ${this._showSearch ? "active" : ""}" data-action="toggle-search" title="Suchen">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  </button>
                  <button class="icon-btn ${this._sortAlpha ? "active" : ""}" data-action="toggle-sort" title="A–Z sortieren">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="7" y1="12" x2="21" y2="12"/><line x1="11" y1="18" x2="21" y2="18"/></svg>
                  </button>
                </div>
              </div>

              ${this._showSearch
                ? `<div class="search-bar">
                     <input class="search-input" type="text" placeholder="Suchen …" value="${escapeHtml(this._searchQuery)}" />
                   </div>`
                : ""}

              ${!this._activeEntity
                ? `<div class="empty-state">Keine To-Do-Liste gefunden.</div>`
                : `
                  <form class="add-bar" style="margin-top:0;margin-bottom:8px;">
                    <input class="add-input" type="text" placeholder="+ Artikel / Aufgabe hinzufügen …" value="${escapeHtml(activeInputVal)}" />
                    <button class="add-submit" type="submit" title="Hinzufügen">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    </button>
                  </form>

                  <div class="task-list" style="flex:1;">
                    ${openItems.length > 0
                      ? openItems.map((i) => this._renderTaskRow(i)).join("")
                      : `<div class="empty-state">${query ? "Keine Treffer." : "Alles erledigt!"}</div>`}
                  </div>

                  ${this._config.show_completed && doneItems.length > 0
                    ? `
                      <button class="completed-toggle" data-action="toggle-completed">
                        <span>Erledigt (${doneItems.length})</span>
                        <span>${this._showCompleted ? "▲" : "▼"}</span>
                      </button>
                      ${this._showCompleted ? `<div class="task-list">${doneItems.map((i) => this._renderTaskRow(i)).join("")}</div>` : ""}
                    `
                    : ""}
                `
              }
              ${this._error ? `<div class="error-banner">${escapeHtml(this._error)}</div>` : ""}
            </section>
          </div>
        </ha-card>
      `;

      this.shadowRoot.querySelectorAll(".side-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          const eid = btn.getAttribute("data-entity");
          if (eid && eid !== this._activeEntity) {
            this._activeEntity = eid;
            this._fetchItems(eid, false);
            this._render();
          }
        });
      });

      this.shadowRoot.querySelector('[data-action="toggle-search"]')?.addEventListener("click", () => {
        this._showSearch = !this._showSearch;
        if (!this._showSearch) this._searchQuery = "";
        this._render();
        if (this._showSearch) setTimeout(() => this.shadowRoot.querySelector(".search-input")?.focus(), 0);
      });

      this.shadowRoot.querySelector('[data-action="toggle-sort"]')?.addEventListener("click", () => {
        this._sortAlpha = !this._sortAlpha;
        this._render();
      });

      this.shadowRoot.querySelector('[data-action="toggle-completed"]')?.addEventListener("click", () => {
        this._showCompleted = !this._showCompleted;
        this._render();
      });

      const searchInput = this.shadowRoot.querySelector(".search-input");
      if (searchInput) {
        searchInput.addEventListener("input", (e) => {
          this._searchQuery = e.target.value;
          this._render();
        });
        if (hadSearchFocus) searchInput.focus();
      }

      if (this._activeEntity) {
        this._bindRowEvents(this.shadowRoot, this._activeEntity, activeItems);
      }

      const form = this.shadowRoot.querySelector(".add-bar");
      const input = this.shadowRoot.querySelector(".add-input");
      if (form && input && this._activeEntity) {
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const val = input.value;
          input.value = "";
          this._addItem(this._activeEntity, val);
        });
        if (hadAddFocus) input.focus();
      }
    }
  }

  if (!customElements.get("taskbutler-tabs-card")) {
    customElements.define("taskbutler-tabs-card", TaskButlerTabsCard);
  }
  if (!customElements.get("taskbutler-hero-card")) {
    customElements.define("taskbutler-hero-card", TaskButlerHeroCard);
  }
  if (!customElements.get("taskbutler-split-card")) {
    customElements.define("taskbutler-split-card", TaskButlerSplitCard);
  }
  if (!customElements.get("taskbutler-tabs-card-editor")) {
    customElements.define("taskbutler-tabs-card-editor", TaskButlerTabsCardEditor);
  }
  if (!customElements.get("taskbutler-hero-card-editor")) {
    customElements.define("taskbutler-hero-card-editor", TaskButlerHeroCardEditor);
  }

  window.customCards = window.customCards || [];
  const registerCard = (entry) => {
    if (!window.customCards.some((c) => c.type === entry.type)) {
      window.customCards.push(entry);
    }
  };
  registerCard({
    type: "taskbutler-tabs-card",
    name: "Task Butler: Multi-Listen Tabs",
    description: "Mehrere Task-Butler-Listen mit Tabs & Fortschrittsring im nativen HA-Look.",
    preview: true,
  });
  registerCard({
    type: "taskbutler-hero-card",
    name: "Task Butler: Hero-Banner",
    description: "Indigo-Cyan Hero-Banner mit Fortschrittsanzeige im nativen HA-Kartenrahmen.",
    preview: true,
  });
  registerCard({
    type: "taskbutler-split-card",
    name: "Task Butler: Split-Dashboard",
    description: "Zwei-Spalten-Dashboard mit Listen-Sidebar, Suche & Sortierung im nativen HA-Look.",
    preview: true,
  });

  console.info(`%c TASK-BUTLER-CARDS %c v${CARD_VERSION} `, "background:#434790;color:#fff;font-weight:700;border-radius:4px 0 0 4px;", "background:#08b1d1;color:#fff;font-weight:700;border-radius:0 4px 4px 0;");
})();
