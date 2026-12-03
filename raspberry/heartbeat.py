import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import psutil
import requests

THERMAL_ZONE_PATH = Path("/sys/class/thermal/thermal_zone0/temp")


class HeartbeatMonitor:

    def __init__(
        self,
        device_id: str,
        max_entries: int = 60,
        interval_seconds: float = 1.0,
        report_url: str | None = None,
        headers_provider: Callable[[bool], dict[str, str]] | None = None,
        verify_ssl: bool = True,
        current_media_id_provider: Callable[[], str | None] | None = None,
    ) -> None:
        if max_entries < 1:
            raise ValueError("max_entries musi być większe lub równe 1")

        self.device_id = device_id
        self.max_entries = max_entries
        self.interval_seconds = interval_seconds
        self.report_url = report_url
        self.headers_provider = headers_provider
        self.verify_ssl = verify_ssl
        self.current_media_id_provider = current_media_id_provider

        self.measurements: dict[str, list[dict[str, Any]]] = {
            self.device_id: []
        }

        self._session = requests.Session()
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._send_failed = False

    @staticmethod
    def _read_temperature_c() -> float | None:
        try:
            if THERMAL_ZONE_PATH.exists():
                raw = THERMAL_ZONE_PATH.read_text(encoding="utf-8").strip()
                return round(int(raw) / 1000.0, 2)
        except (OSError, ValueError):
            pass

        try:
            temps = psutil.sensors_temperatures()
            for entries in temps.values():
                if entries:
                    return round(entries[0].current, 2)
        except (AttributeError, OSError):
            pass

        return None

    def _send_to_api(self, sample: dict[str, Any]) -> None:
        if not self.report_url or not self.headers_provider:
            return

        payload = {
            "timestampUtc": sample["timestamp"],
            "temperatureC": sample["temperature_c"],
            "cpuPercent": sample["cpu_percent"],
            "ramPercent": sample["ram_percent"],
            "currentMediaId": sample["current_media_id"],
        }

        try:
            headers = self.headers_provider(False)
            if "Authorization" not in headers:
                return

            resp = self._session.post(
                self.report_url,
                json=payload,
                headers=headers,
                timeout=2,
                verify=self.verify_ssl,
            )

            if resp.status_code == 401:
                headers = self.headers_provider(True)
                if "Authorization" in headers:
                    resp = self._session.post(
                        self.report_url,
                        json=payload,
                        headers=headers,
                        timeout=2,
                        verify=self.verify_ssl,
                    )

            resp.raise_for_status()

            if self._send_failed:
                print("[HEARTBEAT] Przywrócono wysyłanie pomiarów do API.")
                self._send_failed = False

        except requests.RequestException as e:
            if not self._send_failed:
                print(f"[HEARTBEAT] Błąd wysyłania pomiaru do API: {e}")
                self._send_failed = True

    def collect_once(self) -> dict[str, Any]:
        ram = psutil.virtual_memory()
        current_media_id = (
            self.current_media_id_provider()
            if self.current_media_id_provider
            else None
        )
        sample: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "temperature_c": self._read_temperature_c(),
            "cpu_percent": round(psutil.cpu_percent(interval=None), 1),
            "ram_percent": round(ram.percent, 1),
            "current_media_id": current_media_id,
        }

        with self._lock:
            history = self.measurements.setdefault(self.device_id, [])
            history.append(sample)
            if len(history) > self.max_entries:
                del history[: len(history) - self.max_entries]

        self._send_to_api(sample)
        return sample

    def _run_loop(self) -> None:
        psutil.cpu_percent(interval=None)
        while not self._stop_event.wait(self.interval_seconds):
            self.collect_once()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._run_loop,
            name="HeartbeatMonitor",
            daemon=True,
        )
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread:
            self._thread.join(timeout=2.0)
        self._session.close()

    def get_snapshot(self) -> dict[str, list[dict[str, Any]]]:
        with self._lock:
            return {
                dev_id: list(entries)
                for dev_id, entries in self.measurements.items()
            }

    def get_latest(self) -> dict[str, Any] | None:
        with self._lock:
            history = self.measurements.get(self.device_id, [])
            return dict(history[-1]) if history else None