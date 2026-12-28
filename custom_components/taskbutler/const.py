"""Constants for the Task Butler integration."""

from datetime import timedelta

DOMAIN = "taskbutler"

DEFAULT_API_BASE_URL = "https://europe-west3-task-butler-51b0a.cloudfunctions.net/haApi"
CONF_API_TOKEN = "api_token"
CONF_API_BASE_URL = "api_base_url"
CONF_UPDATE_INTERVAL = "update_interval"

DEFAULT_UPDATE_INTERVAL_SECONDS = 30
UPDATE_INTERVAL = timedelta(seconds=DEFAULT_UPDATE_INTERVAL_SECONDS)

SERVICE_CLEAR_COMPLETED = "clear_completed"

EVENT_ITEM_ADDED = "taskbutler_item_added"
EVENT_ITEM_COMPLETED = "taskbutler_item_completed"
EVENT_ITEM_REMOVED = "taskbutler_item_removed"
