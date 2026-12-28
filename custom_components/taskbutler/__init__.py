"""The Task Butler Home Assistant integration."""

from __future__ import annotations

from pathlib import Path

import voluptuous as vol
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import TaskButlerApiClient
from .const import (
    CONF_API_BASE_URL,
    CONF_API_TOKEN,
    CONF_UPDATE_INTERVAL,
    DEFAULT_API_BASE_URL,
    DEFAULT_UPDATE_INTERVAL_SECONDS,
    DOMAIN,
    SERVICE_CLEAR_COMPLETED,
)
from .coordinator import TaskButlerCoordinator

PLATFORMS: list[Platform] = [
    Platform.TODO,
    Platform.SENSOR,
    Platform.BINARY_SENSOR,
    Platform.BUTTON,
    Platform.CALENDAR,
]

FRONTEND_URL_BASE = "/taskbutler_frontend"
FRONTEND_JS_FILENAME = "taskbutler-cards.js"
FRONTEND_VERSION = "1.3.0"


async def _async_register_frontend(hass: HomeAssistant) -> None:
    """Serve and auto-register the custom Lovelace cards bundle once."""
    if hass.data.setdefault(DOMAIN, {}).get("_frontend_registered"):
        return

    frontend_dir = Path(__file__).parent / "frontend"
    js_path = frontend_dir / FRONTEND_JS_FILENAME
    if not js_path.exists():
        return

    if hasattr(hass.http, "async_register_static_paths"):
        from homeassistant.components.http import StaticPathConfig

        await hass.http.async_register_static_paths(
            [StaticPathConfig(FRONTEND_URL_BASE, str(frontend_dir), cache_headers=False)]
        )
    else:
        hass.http.register_static_path(FRONTEND_URL_BASE, str(frontend_dir), cache_headers=False)

    add_extra_js_url(hass, f"{FRONTEND_URL_BASE}/{FRONTEND_JS_FILENAME}?v={FRONTEND_VERSION}")
    hass.data[DOMAIN]["_frontend_registered"] = True


def _async_register_services(hass: HomeAssistant) -> None:
    """Register domain services once."""
    if hass.services.has_service(DOMAIN, SERVICE_CLEAR_COMPLETED):
        return

    async def _handle_clear_completed(call: ServiceCall) -> None:
        entity_ids = call.data.get("entity_id") or []
        if isinstance(entity_ids, str):
            entity_ids = [entity_ids]
        state_obj = None
        coordinators: list[TaskButlerCoordinator] = [
            v for v in hass.data.get(DOMAIN, {}).values() if isinstance(v, TaskButlerCoordinator)
        ]

        if not entity_ids:
            for coord in coordinators:
                for list_key in list((coord.data or {}).keys()):
                    await coord.async_clear_completed(list_key)
            return

        from homeassistant.helpers import entity_registry as er

        ent_reg = er.async_get(hass)
        for eid in entity_ids:
            ent = ent_reg.async_get(eid)
            if not ent or not ent.unique_id:
                continue
            for coord in coordinators:
                prefix = f"{coord.entry_id}_"
                if ent.unique_id.startswith(prefix):
                    list_key = ent.unique_id[len(prefix) :]
                    await coord.async_clear_completed(list_key)
            _ = state_obj

    hass.services.async_register(
        DOMAIN,
        SERVICE_CLEAR_COMPLETED,
        _handle_clear_completed,
        schema=vol.Schema(
            {
                vol.Optional("entity_id"): cv.entity_ids,
            }
        ),
    )


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload integration when options change."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Task Butler from a config entry."""
    await _async_register_frontend(hass)

    session = async_get_clientsession(hass)
    client = TaskButlerApiClient(
        session=session,
        api_token=entry.data[CONF_API_TOKEN],
        base_url=entry.data.get(CONF_API_BASE_URL, DEFAULT_API_BASE_URL),
    )
    interval_sec = entry.options.get(CONF_UPDATE_INTERVAL, DEFAULT_UPDATE_INTERVAL_SECONDS)
    coordinator = TaskButlerCoordinator(hass, client, entry.entry_id, interval_sec)
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    _async_register_services(hass)

    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
    return unload_ok
