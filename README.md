# Task Butler for Home Assistant

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz)
[![Version](https://img.shields.io/badge/version-1.3.0-08b1d1.svg)](https://musilli-labs.de)

> **Beta-Hinweis:** Diese Integration befindet sich aktuell in der **Beta-Phase** und setzt die **Task-Butler-Android-Beta** (mit aktiviertem Google-Konto) voraus.

Verbinde deine **Task-Butler**-Einkaufs- und Aufgabenlisten nahtlos mit Home Assistant – inklusive echter **Zwei-Wege-Synchronisation**, **3 eigenen Dashboard-Karten**, **Sensoren**, **Buttons**, **Kalender** und **Live-Events** für Automationen.

Geschützte Bereiche aus Task Butler werden aus Datenschutzgründen niemals an Home Assistant übertragen.

---

## Features

- **Zwei-Wege-To-Do-Listen (`todo.*`):** Anzeigen, Hinzufügen, Bearbeiten, Abhaken/Wiederöffnen, Fälligkeitsdatum, Beschreibung und Löschen – inklusive sofortiger Aktualisierung, auch wenn das Smartphone gerade gesperrt oder offline ist.
- **3 mitgelieferte Dashboard-Karten** (automatisch registriert, im nativen Home-Assistant-Kartenrahmen):
  - **Task Butler: Multi-Listen Tabs** (`custom:taskbutler-tabs-card`) – mehrere Listen umschaltbar mit Fortschrittsring & Quick-Add
  - **Task Butler: Split-Dashboard** (`custom:taskbutler-split-card`) – Zwei-Spalten-Ansicht mit Sidebar, Suche & A–Z-Sortierung (responsiv)
  - **Task Butler: Hero-Banner** (`custom:taskbutler-hero-card`) – Indigo→Cyan Hero-Header mit schwebendem Aufgabenbereich & Floating-`+`-Button
  - **Mengen-Stepper (`− 1 +`)** in allen 3 Karten direkt integriert
- **Saubere Geräte-Gruppierung:** Ein **Task Butler**-Hub-Gerät plus ein eigenes Gerät pro freigegebener Liste.
- **Sensoren (`sensor.*`):** Offene Aufgaben (gesamt), Erledigte (gesamt), Fortschritt (%), Heute fällig, Überfällige Aufgaben, Nächste fällige Aufgabe sowie *Offen* & *Fortschritt %* pro Liste.
- **Binary-Sensoren (`binary_sensor.*`):** *Überfällige Aufgaben vorhanden* (gesamt) und *Offene Einträge vorhanden* (pro Liste).
- **Aktionen / Buttons (`button.*`):** *Jetzt synchronisieren* und *Erledigte aufräumen* (pro Liste).
- **Kalender (`calendar.*`):** Alle offenen Aufgaben mit Fälligkeitsdatum automatisch im Home-Assistant-Kalender.
- **Service:** `taskbutler.clear_completed` (einzelne Liste oder alle Listen aufräumen).
- **Live-Events:** `taskbutler_item_added`, `taskbutler_item_completed`, `taskbutler_item_removed`.
- **UI-Optionen & Re-Auth:** Abfrage-Intervall (`15 s` bis `5 Min.`) direkt in der HA-UI konfigurierbar; sauberer Token-Wechsel bei widerrufenem Token.

---

## Installation über HACS (Custom Repository)

1. Öffne **HACS** in Home Assistant.
2. Klicke oben rechts auf **`⋮` → Benutzerdefinierte Repositories**.
3. Füge die GitHub-URL dieses Repositories ein und wähle als Kategorie **`Integration`**.
4. Suche nach **Task Butler** → **Herunterladen** → **Home Assistant neu starten**.

## Manuelle Installation

1. Kopiere `custom_components/taskbutler` nach `/config/custom_components/taskbutler/`.
2. Starte **Home Assistant** neu.

---

## Einrichtung

1. Öffne in der **Task-Butler-App**: **Einstellungen → Home Assistant** *(Google-Anmeldung erforderlich)*.
2. Aktiviere **Home-Assistant-Integration aktivieren**.
3. Wähle unter **Freigegebene Listen** die gewünschten Listen aus.
4. Tippe auf **Zugangs-Token erstellen** und kopiere das Token *(wird nur einmal angezeigt; serverseitig nur als SHA-256-Hash gespeichert)*.
5. In Home Assistant: **Einstellungen → Geräte & Dienste → Integration hinzufügen → „Task Butler“** → API-Token einfügen *(API-Basis-URL unverändert lassen)* → **Absenden**.

---

## Datenschutz

Mehr Informationen findest du in der [Datenschutzerklärung von Task Butler](https://musilli-labs.de/privacy-task-butler.html).

## Lizenz

MIT © 2026 Marco Daniel Musilli ([Musilli Labs](https://musilli-labs.de))
