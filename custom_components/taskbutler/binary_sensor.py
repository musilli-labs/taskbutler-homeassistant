"""Binary sensor platform for Task Butler (automation triggers)."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from homeassistant.components.binary_sensor import BinarySensorEntity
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
    """Set up Task Butler binary sensors."""
    coordinator: TaskButlerCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([TaskButlerOverdueBinarySensor(coordinator, entry.entry_id)])

    known_list_keys: set[str] = set()

    @callback
    def _sync_list_sensors() -> None:
        new_entities: list[BinarySensorEntity] = []
        for list_key in coordinator.data or {}:
            if list_key not in known_list_keys:
                known_list_keys.add(list_key)
                new_entities.append(TaskButlerListNotEmptySensor(coordinator, entry.entry_id, list_key))
        if new_entities:
            async_add_entities(new_entities)

    _sync_list_sensors()
    entry.async_on_unload(coordinator.async_add_listener(_sync_list_sensors))


class TaskButlerOverdueBinarySensor(CoordinatorEntity[TaskButlerCoordinator], BinarySensorEntity):
    """On when at least one open task across shared lists is overdue."""

    _attr_has_entity_name = True
    _attr_name = "Überfällige Aufgaben vorhanden"
    _attr_icon = "mdi:alert-circle-outline"

    def __init__(self, coordinator: TaskButlerCoordinator, entry_id: str) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._attr_unique_id = f"{entry_id}_binary_overdue"

    @property
    def device_info(self) -> DeviceInfo:
        return build_hub_device_info(self._entry_id)

    @property
    def is_on(self) -> bool:
        today = date.today()
        for entry in (self.coordinator.data or {}).values():
            for item in entry.get("items") or []:
                if item.get("status") != "completed":
                    d = _due_date(item)
                    if d is not None and d < today:
                        return True
        return False


class TaskButlerListNotEmptySensor(CoordinatorEntity[TaskButlerCoordinator], BinarySensorEntity):
    """On when a specific list has at least one open item."""

    _attr_has_entity_name = True
    _attr_name = "Offene Einträge vorhanden"
    _attr_icon = "mdi:playlist-check"

    def __init__(
        self,
        coordinator: TaskButlerCoordinator,
        entry_id: str,
        list_key: str,
    ) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._list_key = list_key
        self._attr_unique_id = f"{entry_id}_{list_key}_binary_not_empty"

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
    def is_on(self) -> bool:
        entry = (self.coordinator.data or {}).get(self._list_key) or {}
        return any(i.get("status") != "completed" for i in (entry.get("items") or []))
