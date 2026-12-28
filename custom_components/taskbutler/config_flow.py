"""Config flow, re-auth flow, and options flow for Task Butler integration."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import TaskButlerApiClient, TaskButlerAuthError, TaskButlerConnectionError
from .const import (
    CONF_API_BASE_URL,
    CONF_API_TOKEN,
    CONF_UPDATE_INTERVAL,
    DEFAULT_API_BASE_URL,
    DEFAULT_UPDATE_INTERVAL_SECONDS,
    DOMAIN,
)

STEP_USER_DATA_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_API_TOKEN): str,
        vol.Optional(CONF_API_BASE_URL, default=DEFAULT_API_BASE_URL): str,
    }
)


class TaskButlerConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Task Butler."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: config_entries.ConfigEntry,
    ) -> TaskButlerOptionsFlowHandler:
        return TaskButlerOptionsFlowHandler(config_entry)

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}

        if user_input is not None:
            token = user_input[CONF_API_TOKEN].strip()
            base_url = (user_input.get(CONF_API_BASE_URL) or DEFAULT_API_BASE_URL).strip()

            session = async_get_clientsession(self.hass)
            client = TaskButlerApiClient(session, token, base_url)
            try:
                await client.async_get_lists()
            except TaskButlerAuthError:
                errors["base"] = "invalid_auth"
            except TaskButlerConnectionError:
                errors["base"] = "cannot_connect"
            else:
                await self.async_set_unique_id(f"taskbutler_{token[-12:]}")
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title="Task Butler",
                    data={
                        CONF_API_TOKEN: token,
                        CONF_API_BASE_URL: base_url,
                    },
                )

        return self.async_show_form(
            step_id="user",
            data_schema=STEP_USER_DATA_SCHEMA,
            errors=errors,
        )

    async def async_step_reauth(
        self, entry_data: dict[str, Any]
    ) -> FlowResult:
        """Handle re-authentication when the API token was revoked or rotated."""
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Ask the user for the new Task Butler API token."""
        errors: dict[str, str] = {}
        reauth_entry = self._get_reauth_entry()

        if user_input is not None:
            token = user_input[CONF_API_TOKEN].strip()
            base_url = reauth_entry.data.get(CONF_API_BASE_URL, DEFAULT_API_BASE_URL)
            session = async_get_clientsession(self.hass)
            client = TaskButlerApiClient(session, token, base_url)
            try:
                await client.async_get_lists()
            except TaskButlerAuthError:
                errors["base"] = "invalid_auth"
            except TaskButlerConnectionError:
                errors["base"] = "cannot_connect"
            else:
                return self.async_update_reload_and_abort(
                    reauth_entry,
                    data_updates={CONF_API_TOKEN: token},
                )

        return self.async_show_form(
            step_id="reauth_confirm",
            data_schema=vol.Schema({vol.Required(CONF_API_TOKEN): str}),
            errors=errors,
        )


class TaskButlerOptionsFlowHandler(config_entries.OptionsFlow):
    """Allow changing the polling interval from the Home Assistant UI."""

    def __init__(self, config_entry: config_entries.ConfigEntry) -> None:
        self._config_entry = config_entry

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        if user_input is not None:
            return self.async_create_entry(title="", data=user_input)

        current = self._config_entry.options.get(
            CONF_UPDATE_INTERVAL, DEFAULT_UPDATE_INTERVAL_SECONDS
        )
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_UPDATE_INTERVAL, default=current): vol.In(
                        {
                            15: "15 Sekunden",
                            30: "30 Sekunden (Standard)",
                            60: "1 Minute",
                            120: "2 Minuten",
                            300: "5 Minuten",
                        }
                    )
                }
            ),
        )
