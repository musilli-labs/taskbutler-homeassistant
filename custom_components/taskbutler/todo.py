"""TodoListEntity platform for Task Butler (two-way sync with DeviceInfo)."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import TaskButlerCoordinator, build_list_device_info


def _due_to_millis(due: date | datetime | None) -> int | None:
    if due is None:
        return None
    if isinstance(due, datetime):
        if due.tzinfo is None:
            due = due.replace(tzinfo=timezone.utc)
        return int(due.timestamp() * 1000)
    dt = datetime(due.year, due.month, due.day, 12, 0, 0, tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


def _millis_to_date(millis: int | None) -> date | None:
    if not isinstance(millis, (int, float)) or millis <= 0:
        return None
    return datetime.fromtimestamp(millis / 1000, tz=timezone.utc).date()


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Task Butler todo list entities from a config entry."""
    coordinator: TaskButlerCoordinator = hass.data[DOMAIN][entry.entry_id]
    known_keys: set[str] = set()

    @callback
    def _sync_entities() -> None:
        data = coordinator.data or {}
        new_entities: list[TaskButlerTodoListEntity] = []
        for list_key in data:
            if list_key not in known_keys:
                known_keys.add(list_key)
                new_entities.append(TaskButlerTodoListEntity(coordinator, entry.entry_id, list_key))
        if new_entities:
            async_add_entities(new_entities)

    _sync_entities()
    entry.async_on_unload(coordinator.async_add_listener(_sync_entities))


class TaskButlerTodoListEntity(CoordinatorEntity[TaskButlerCoordinator], TodoListEntity):
    """Represents a single shared Task Butler list as a Home Assistant To-Do List."""

    _attr_has_entity_name = False
    _attr_supported_features = (
        TodoListEntityFeature.CREATE_TODO_ITEM
        | TodoListEntityFeature.UPDATE_TODO_ITEM
        | TodoListEntityFeature.DELETE_TODO_ITEM
        | TodoListEntityFeature.SET_DUE_DATE_ON_ITEM
        | TodoListEntityFeature.SET_DESCRIPTION_ON_ITEM
    )

    def __init__(
        self,
        coordinator: TaskButlerCoordinator,
        entry_id: str,
        list_key: str,
    ) -> None:
        super().__init__(coordinator)
        self._entry_id = entry_id
        self._list_key = list_key
        self._attr_unique_id = f"{entry_id}_{list_key}"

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
    def name(self) -> str:
        entry = (self.coordinator.data or {}).get(self._list_key)
        if entry and isinstance(entry.get("meta"), dict):
            return str(entry["meta"].get("name") or self._list_key)
        return self._list_key

    @property
    def available(self) -> bool:
        return super().available and self._list_key in (self.coordinator.data or {})

    @property
    def todo_items(self) -> list[TodoItem]:
        entry = (self.coordinator.data or {}).get(self._list_key)
        if not entry:
            return []
        raw_items: list[dict[str, Any]] = entry.get("items") or []
        items: list[TodoItem] = []
        for raw in raw_items:
            status = (
                TodoItemStatus.COMPLETED
                if raw.get("status") == "completed"
                else TodoItemStatus.NEEDS_ACTION
            )
            items.append(
                TodoItem(
                    uid=str(raw.get("uid", "")),
                    summary=str(raw.get("summary", "")),
                    status=status,
                    due=_millis_to_date(raw.get("due")),
                    description=str(raw.get("description") or "") or None,
                )
            )
        return items

    async def async_create_todo_item(self, item: TodoItem) -> None:
        await self.coordinator.client.async_add_item(
            self._list_key,
            summary=item.summary or "",
            description=item.description,
            due_millis=_due_to_millis(item.due),
        )
        await self.coordinator.async_request_refresh()

    async def async_update_todo_item(self, item: TodoItem) -> None:
        if not item.uid:
            return
        status_str = (
            "completed"
            if item.status == TodoItemStatus.COMPLETED
            else "needs_action"
        )
        await self.coordinator.client.async_update_item(
            self._list_key,
            item.uid,
            summary=item.summary,
            description=item.description if item.description is not None else "",
            status=status_str,
            due_millis=_due_to_millis(item.due),
            update_due=True,
        )
        await self.coordinator.async_request_refresh()

    async def async_delete_todo_items(self, uids: list[str]) -> None:
        if not uids:
            return
        await self.coordinator.client.async_delete_items(self._list_key, uids)
        await self.coordinator.async_request_refresh()
