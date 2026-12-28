"""Async HTTP client for the Task Butler Home Assistant Cloud API."""

from __future__ import annotations

from typing import Any

import aiohttp


class TaskButlerAuthError(Exception):
    """Raised when the API token is missing or invalid."""


class TaskButlerConnectionError(Exception):
    """Raised when the API cannot be reached or returns an unexpected error."""


class TaskButlerApiClient:
    """Communicates with Task Butler Cloud Functions using a hashed Bearer token."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        api_token: str,
        base_url: str,
    ) -> None:
        self._session = session
        self._api_token = api_token.strip()
        self._base_url = base_url.rstrip("/")

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._api_token}",
            "Content-Type": "application/json",
        }

    async def _request(
        self,
        method: str,
        path: str,
        json_body: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        url = f"{self._base_url}{path}"
        try:
            async with self._session.request(
                method,
                url,
                headers=self._headers(),
                json=json_body,
                timeout=aiohttp.ClientTimeout(total=15),
            ) as resp:
                if resp.status == 401:
                    raise TaskButlerAuthError("Invalid or revoked Task Butler API token")
                if resp.status >= 400:
                    text = await resp.text()
                    raise TaskButlerConnectionError(
                        f"Task Butler API error ({resp.status}): {text}"
                    )
                if resp.status == 204:
                    return {}
                return await resp.json(content_type=None)
        except (TaskButlerAuthError, TaskButlerConnectionError):
            raise
        except Exception as err:
            raise TaskButlerConnectionError(f"Connection failed: {err}") from err

    async def async_get_lists(self) -> list[dict[str, Any]]:
        """Return all lists shared with Home Assistant."""
        data = await self._request("GET", "/lists")
        raw = data.get("lists")
        return raw if isinstance(raw, list) else []

    async def async_get_items(self, list_key: str) -> list[dict[str, Any]]:
        """Return all items for a given listKey."""
        data = await self._request("GET", f"/lists/{list_key}/items")
        raw = data.get("items")
        return raw if isinstance(raw, list) else []

    async def async_add_item(
        self,
        list_key: str,
        summary: str,
        description: str | None = None,
        due_millis: int | None = None,
    ) -> dict[str, Any]:
        """Queue adding a new item to a Task Butler list."""
        payload: dict[str, Any] = {"summary": summary}
        if description is not None:
            payload["description"] = description
        if due_millis is not None:
            payload["due"] = due_millis
        return await self._request("POST", f"/lists/{list_key}/items", json_body=payload)

    async def async_update_item(
        self,
        list_key: str,
        item_uid: str,
        *,
        summary: str | None = None,
        description: str | None = None,
        status: str | None = None,
        due_millis: int | None = None,
        update_due: bool = False,
    ) -> dict[str, Any]:
        """Queue updating an item in a Task Butler list."""
        payload: dict[str, Any] = {}
        if summary is not None:
            payload["summary"] = summary
        if description is not None:
            payload["description"] = description
        if status is not None:
            payload["status"] = status
        if update_due:
            payload["due"] = due_millis
        return await self._request(
            "PATCH",
            f"/lists/{list_key}/items/{item_uid}",
            json_body=payload,
        )

    async def async_delete_items(
        self,
        list_key: str,
        item_uids: list[str],
    ) -> dict[str, Any]:
        """Queue deleting one or more items from a Task Butler list."""
        return await self._request(
            "POST",
            f"/lists/{list_key}/items/delete",
            json_body={"itemIds": item_uids},
        )
