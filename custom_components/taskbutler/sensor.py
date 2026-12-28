"""Sensor platform for Task Butler (overview & per-list metrics)."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import (
    TaskButlerCoordinator,
    build_hub_device_info,
    build_list_device_info,
)


def _all_items(data: dict[str, dict[str, Any]] | None) -> list[tuple[str, dict[str, Any]]]:
    out: list[tuple[str, dict[str, Any]]] = []
    for list_key, entry in (data or {}).items():
        list_name = str((entry.get("meta") or {}).get("name") or list_key)
        for item in entry.get("items") or []:
            out.append((list_name, item))
    return out


def _due_date(item: dict[str, Any]) -> date | None:
    raw = item.get("due")
    if not isinstance(raw, (int, float)) or raw <= 0:
        return None
    return datetime.fromtimestamp(raw / 1000, tz=timezone.utc).date()


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Task Butler sensors."""
    coordinator: TaskButlerCoordinator = hass.data[DOMAIN][entry.entry_id]
    entities: list[SensorEntity] = [
        TaskButlerTotalSensor(coordinator, entry.entry_id, "open_total", "Offene Aufgaben (gesamt)", "mdi:checkbox-blank-circle-outline"),
        TaskButlerTotalSensor(coordinator, entry.entry_id, "completed_total", "Erledigte Aufgaben (gesamt)", "mdi:checkbox-marked-circle-outline"),
        TaskButlerTotalSensor(coordinator, entry.entry_id, "progress_total", "Fortschritt (gesamt)", "mdi:progress-check", unit="%"),
        TaskButlerTotalSensor(coordinator, entry.entry_id, "due_today", "Heute fällig", "mdi:calendar-today"),
        TaskButlerTotalSensor(coordinator, entry.entry_id, "overdue", "Überfällige Aufgaben", "mdi:calendar-alert"),
        TaskButlerNextDueSensor(coordinator, entry.entry_id),
    ]
    async_add_entities(entities)

    known_list_keys: set[str] = set()

    @callback
    def _sync_list_sensors() -> None:
        new_entities: list[SensorEntity] = []
        for list_key in coordinator.data or {}:
            if list_key not in known_list_keys:
                known_list_keys.add(list_key)
                new_entities.append(TaskButlerListSensor(coordinator, entry.entry_id, list_key, "open"))
                new_entities.append(TaskButlerListSensor(coordinator, entry.entry_id, list_key, "progress"))
        if new_entities:
            async_add_entities(new_entities)

    _sync_list_sensors()
    entry.async_on_unload(coordinator.async_add_listener(_sync_list_sensors))


class TaskButlerTotalSensor(CoordinatorEntity[TaskButlerCoordinator], SensorEntity):
    """Global summary sensor across all shared Task Butler lists."""

    _attr_has_entity_name = True
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(
        self,
        coordinator: TaskButlerCoordinator,
        entry_id: str,
        metric: str,
        name: str,
        icon: str,
        unit: str | None = None,
    ) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._metric = metric
        self._attr_name = name
        self._attr_icon = icon
        self._attr_unique_id = f"{entry_id}_sensor_{metric}"
        if unit:
            self._attr_native_unit_of_measurement = unit

    @property
    def device_info(self) -> DeviceInfo:
        return build_hub_device_info(self._entry_id)

    @property
    def native_value(self) -> int:
        items = _all_items(self.coordinator.data)
        today = date.today()
        open_items = [i for _, i in items if i.get("status") != "completed"]
        done_items = [i for _, i in items if i.get("status") == "completed"]
        if self._metric == "open_total":
            return len(open_items)
        if self._metric == "completed_total":
            return len(done_items)
        if self._metric == "progress_total":
            total = len(items)
            return round((len(done_items) / total) * 100) if total > 0 else 0
        if self._metric == "due_today":
            return sum(1 for i in open_items if _due_date(i) == today)
        if self._metric == "overdue":
            return sum(1 for i in open_items if (d := _due_date(i)) is not None and d < today)
        return 0


class TaskButlerNextDueSensor(CoordinatorEntity[TaskButlerCoordinator], SensorEntity):
    """Text sensor displaying the next upcoming due task."""

    _attr_has_entity_name = True
    _attr_name = "Nächste fällige Aufgabe"
    _attr_icon = "mdi:calendar-clock"

    def __init__(self, coordinator: TaskButlerCoordinator, entry_id: str) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._attr_unique_id = f"{entry_id}_sensor_next_due"

    @property
    def device_info(self) -> DeviceInfo:
        return build_hub_device_info(self._entry_id)

    def _find_next(self) -> tuple[str, dict[str, Any], date] | None:
        candidates: list[tuple[date, str, dict[str, Any]]] = []
        for list_name, item in _all_items(self.coordinator.data):
            if item.get("status") == "completed":
                continue
            d = _due_date(item)
            if d is not None:
                candidates.append((d, list_name, item))
        if not candidates:
            return None
        candidates.sort(key=lambda x: x[0])
        due, list_name, item = candidates[0]
        return list_name, item, due

    @property
    def native_value(self) -> str:
        found = self._find_next()
        if not found:
            return "Keine"
        _, item, _ = found
        return str(item.get("summary") or "Unbenannt")[:250]

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        found = self._find_next()
        if not found:
            return {}
        list_name, item, due = found
        return {
            "list_name": list_name,
            "due_date": due.isoformat(),
            "overdue": due < date.today(),
            "description": item.get("description") or "",
        }


class TaskButlerListSensor(CoordinatorEntity[TaskButlerCoordinator], SensorEntity):
    """Per-list open count or progress percentage sensor."""

    _attr_has_entity_name = True
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(
        self,
        coordinator: TaskButlerCoordinator,
        entry_id: str,
        list_key: str,
        metric: str,
    ) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._list_key = list_key
        self._metric = metric
        self._attr_unique_id = f"{entry_id}_{list_key}_sensor_{metric}"
        if metric == "open":
            self._attr_name = "Offen"
            self._attr_icon = "mdi:format-list-checks"
        else:
            self._attr_name = "Fortschritt"
            self._attr_icon = "mdi:progress-check"
            self._attr_native_unit_of_measurement = "%"

    @property
    def device_info(self) -> DeviceInfo:
        meta = ((self.coordinator.data or {}).get(self._list_key) or {}).get("meta") or {}
        return build_list_device_info(
            self._entry_id,
            self._list_key,
            str(meta.get("name") or self._list_key),
            bool(meta.get("isShoppingList")),
        )

    @property
    def available(self) -> bool:
        return super().available and self._list_key in (self.coordinator.data or {})

    @property
    def native_value(self) -> int:
        entry = (self.coordinator.data or {}).get(self._list_key) or {}
        items = entry.get("items") or []
        open_count = sum(1 for i in items if i.get("status") != "completed")
        if self._metric == "open":
            return open_count
        total = len(items)
        done_count = total - open_count
        return round((done_count / total) * 100) if total > 0 else 0
