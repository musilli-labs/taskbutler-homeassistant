"""Button platform for Task Butler (sync now & clear completed)."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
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


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Task Butler action buttons."""
    coordinator: TaskButlerCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([TaskButlerRefreshButton(coordinator, entry.entry_id)])

    known_list_keys: set[str] = set()

    @callback
    def _sync_buttons() -> None:
        new_entities: list[ButtonEntity] = []
        for list_key in coordinator.data or {}:
            if list_key not in known_list_keys:
                known_list_keys.add(list_key)
                new_entities.append(TaskButlerClearCompletedButton(coordinator, entry.entry_id, list_key))
        if new_entities:
            async_add_entities(new_entities)

    _sync_buttons()
    entry.async_on_unload(coordinator.async_add_listener(_sync_buttons))


class TaskButlerRefreshButton(CoordinatorEntity[TaskButlerCoordinator], ButtonEntity):
    """Triggers an immediate cloud refresh of all Task Butler lists."""

    _attr_has_entity_name = True
    _attr_name = "Jetzt synchronisieren"
    _attr_icon = "mdi:refresh"

    def __init__(self, coordinator: TaskButlerCoordinator, entry_id: str) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._attr_unique_id = f"{entry_id}_button_sync_now"

    @property
    def device_info(self) -> DeviceInfo:
        return build_hub_device_info(self._entry_id)

    async def async_press(self) -> None:
        await self.coordinator.async_request_refresh()


class TaskButlerClearCompletedButton(CoordinatorEntity[TaskButlerCoordinator], ButtonEntity):
    """Deletes all completed items in a specific Task Butler list."""

    _attr_has_entity_name = True
    _attr_name = "Erledigte aufräumen"
    _attr_icon = "mdi:broom"

    def __init__(
        self,
        coordinator: TaskButlerCoordinator,
        entry_id: str,
        list_key: str,
    ) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._list_key = list_key
        self._attr_unique_id = f"{entry_id}_{list_key}_button_clear_completed"

    @property
    def device_info(self) -> DeviceInfo:
        meta = ((self.coordinator.data or {}).get(self._list_key) or {}).get("meta") or {}
        return build_list_device_info(
            self._entry_id,
            self._list_key,
            str(meta.get("name") or self._list_key),
            bool(meta.get("isShoppingList")),
        )

    async def async_press(self) -> None:
        await self.coordinator.async_clear_completed(self._list_key)
