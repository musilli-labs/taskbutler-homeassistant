"""DataUpdateCoordinator for Task Butler with live event diffing."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import TaskButlerApiClient, TaskButlerAuthError, TaskButlerConnectionError
from .const import (
    DEFAULT_UPDATE_INTERVAL_SECONDS,
    DOMAIN,
    EVENT_ITEM_ADDED,
    EVENT_ITEM_COMPLETED,
    EVENT_ITEM_REMOVED,
)

_LOGGER = logging.getLogger(__name__)


def build_hub_device_info(entry_id: str) -> DeviceInfo:
    """Return DeviceInfo for the main Task Butler hub device."""
    return DeviceInfo(
        identifiers={(DOMAIN, f"{entry_id}_hub")},
        name="Task Butler",
        manufacturer="Musilli Labs",
        model="Cloud Sync Hub",
    )


def build_list_device_info(entry_id: str, list_key: str, list_name: str, is_shopping: bool = False) -> DeviceInfo:
    """Return DeviceInfo grouping all entities of a single Task Butler list."""
    return DeviceInfo(
        identifiers={(DOMAIN, f"{entry_id}_{list_key}")},
        name=list_name,
        manufacturer="Musilli Labs",
        model="Einkaufsliste" if is_shopping else "Aufgabenliste",
        via_device=(DOMAIN, f"{entry_id}_hub"),
    )


class TaskButlerCoordinator(DataUpdateCoordinator[dict[str, dict[str, Any]]]):
    """Polls Task Butler lists and their items from Firebase and emits HA bus events."""

    def __init__(
        self,
        hass: HomeAssistant,
        client: TaskButlerApiClient,
        entry_id: str,
        update_interval_seconds: int = DEFAULT_UPDATE_INTERVAL_SECONDS,
    ) -> None:
        super().__init__(
            hass,
            _LOGGER,
            name=DOMAIN,
            update_interval=timedelta(seconds=max(10, int(update_interval_seconds))),
        )
        self.client = client
        self.entry_id = entry_id
        self._has_initial_data = False

    def _emit_diff_events(
        self,
        old_data: dict[str, dict[str, Any]],
        new_data: dict[str, dict[str, Any]],
    ) -> None:
        """Fire Home Assistant bus events when items are added, completed, or removed."""
        for list_key, new_entry in new_data.items():
            list_name = str((new_entry.get("meta") or {}).get("name") or list_key)
            old_items = {
                str(i.get("uid", "")): i
                for i in (old_data.get(list_key, {}).get("items") or [])
                if i.get("uid")
            }
            new_items = {
                str(i.get("uid", "")): i
                for i in (new_entry.get("items") or [])
                if i.get("uid")
            }

            # Ignore transient pending_* -> task_* handoff duplicates
            old_titles_open = {
                str(i.get("summary", "")).strip().lower()
                for i in old_items.values()
                if i.get("status") != "completed"
            }

            for uid, item in new_items.items():
                summary = str(item.get("summary") or "")
                norm = summary.strip().lower()
                if uid not in old_items:
                    if not (uid.startswith("task_") and norm in old_titles_open):
                        self.hass.bus.async_fire(
                            EVENT_ITEM_ADDED,
                            {
                                "list_key": list_key,
                                "list_name": list_name,
                                "uid": uid,
                                "summary": summary,
                            },
                        )
                elif (
                    old_items[uid].get("status") != "completed"
                    and item.get("status") == "completed"
                ):
                    self.hass.bus.async_fire(
                        EVENT_ITEM_COMPLETED,
                        {
                            "list_key": list_key,
                            "list_name": list_name,
                            "uid": uid,
                            "summary": summary,
                        },
                    )

            new_titles_open = {
                str(i.get("summary", "")).strip().lower()
                for i in new_items.values()
                if i.get("status") != "completed"
            }
            for uid, item in old_items.items():
                if uid not in new_items:
                    summary = str(item.get("summary") or "")
                    norm = summary.strip().lower()
                    if not (uid.startswith("pending_") and norm in new_titles_open):
                        self.hass.bus.async_fire(
                            EVENT_ITEM_REMOVED,
                            {
                                "list_key": list_key,
                                "list_name": list_name,
                                "uid": uid,
                                "summary": summary,
                            },
                        )

    async def _async_update_data(self) -> dict[str, dict[str, Any]]:
        """Fetch all Home-Assistant-shared lists and their items."""
        try:
            lists = await self.client.async_get_lists()
            result: dict[str, dict[str, Any]] = {}
            for entry in lists:
                list_key = entry.get("listKey")
                if not isinstance(list_key, str) or not list_key:
                    continue
                items = await self.client.async_get_items(list_key)
                result[list_key] = {
                    "meta": entry,
                    "items": items,
                }

            if self._has_initial_data and self.data:
                self._emit_diff_events(self.data, result)
            self._has_initial_data = True
            return result
        except TaskButlerAuthError as err:
            raise ConfigEntryAuthFailed(str(err)) from err
        except TaskButlerConnectionError as err:
            raise UpdateFailed(str(err)) from err

    async def async_clear_completed(self, list_key: str) -> int:
        """Delete all completed items in a single list and refresh."""
        entry = (self.data or {}).get(list_key)
        if not entry:
            return 0
        completed_uids = [
            str(item.get("uid"))
            for item in (entry.get("items") or [])
            if item.get("status") == "completed" and item.get("uid")
        ]
        if not completed_uids:
            return 0
        await self.client.async_delete_items(list_key, completed_uids)
        await self.async_request_refresh()
        return len(completed_uids)
