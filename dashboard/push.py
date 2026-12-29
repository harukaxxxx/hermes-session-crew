"""Coalesce SessionCrew's best-effort refresh hints across plugin namespaces."""
import os
import sys
import threading
from types import ModuleType


class _Push:
    def __init__(self, event):
        self.event = event
        self.lock = threading.Lock()
        self.running = self.pending = False

    def schedule(self):
        with self.lock:
            self.pending = True
            if self.running:
                return
            self.running = True
        self._arm()

    def _arm(self):
        try:
            timer = threading.Timer(.25, self._send)
            timer.daemon = True
            timer.start()
        except Exception:
            with self.lock:
                self.running = False

    def _send(self):
        with self.lock:
            self.pending = False
        try:
            from hermes_cli.plugin_events import broadcast_plugin_event
            broadcast_plugin_event('sessioncrew', self.event, {})
        except Exception:
            pass  # A lost hint is repaired by polling.
        finally:
            with self.lock:
                again = self.running = self.pending
            if again:
                self._arm()


# Hermes loads separate module namespaces. Share only the plugin's own
# process-local coalescers; a fork gets different slots and locks.
def _push(topic):
    key = f'_sessioncrew_{topic}_push_{os.getpid()}'
    slot = sys.modules.get(key)
    if slot is None:
        candidate = ModuleType(key)
        candidate.__dict__['push'] = _Push(f'{topic}.changed')
        slot = sys.modules.setdefault(key, candidate)
    slot.__dict__['push'].schedule()
