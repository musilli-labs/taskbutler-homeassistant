"""Calendar platform for Task Butler (shows all open tasks with due dates)."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import TaskButlerCoordinator, build_hub_device_info


def _build_events(data: dict[str, dict[str, Any]] | None) -> list[CalendarEvent]:
    events: list[CalendarEvent] = []
    for list_key, entry in (data or {}).items():
        list_name = str((entry.get("meta") or {}).get("name") or list_key)
        for item in entry.get("items") or []:
            if item.get("status") == "completed":
                continue
            raw_due = item.get("due")
            if not isinstance(raw_due, (int, float)) or raw_due <= 0:
                continue
            d: date = datetime.fromtimestamp(raw_due / 1000, tz=timezone.utc).date()
            events.append(
                CalendarEvent(
                    summary=f"{item.get('summary') or 'Aufgabe'} ({list_name})",
                    start=d,
                    end=d + timedelta(days=1),
                    description=str(item.get("description") or "") or None,
                    uid=str(item.get("uid") or ""),
                )
            )
    events.sort(key=lambda e: e.start)
    return events


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up the Task Butler calendar entity."""
    coordinator: TaskButlerCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([TaskButlerCalendarEntity(coordinator, entry.entry_id)])


class TaskButlerCalendarEntity(CoordinatorEntity[TaskButlerCoordinator], CalendarEntity):
    """Calendar showing all open due-dated tasks across shared lists."""

    _attr_has_entity_name = True
    _attr_name = "Aufgaben-Kalender"
    _attr_icon = "mdi:calendar-check"

    def __init__(self, coordinator: TaskButlerCoordinator, entry_id: str) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._attr_unique_id = f"{entry_id}_calendar"

    @property
    def device_info(self) -> DeviceInfo:
        return build_hub_device_info(self._entry_id)

    @property
    def event(self) -> CalendarEvent | None:
        today = date.today()
        upcoming = [e for e in _build_events(self.coordinator.data) if e.end > today]
        return upcoming[0] if upcoming else None

    async def async_get_events(
        self,
        hass: HomeAssistant,
        start_date: datetime,
        end_date: datetime,
    ) -> list[CalendarEvent]:
        start_d = start_date.date()
        end_d = end_date.date()
        return [
            e
            for e in _build_events(self.coordinator.data)
            if e.end > start_d and e.start <= end_d
        ]
