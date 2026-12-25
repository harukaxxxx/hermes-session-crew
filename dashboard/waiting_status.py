"""Positive evidence of live, pending delivery to a stored foreground parent."""
import json
import math
import os
import stat
from itertools import islice

from gateway.status import get_process_start_time, start_time_fingerprints_match

_WINDOW = 48 * 3600
_MAX_CHECKPOINT = 1024 * 1024
_MAX_CANDIDATES = 128


def _positive_int(value):
    return type(value) is int and value > 0


def _recent(value, now):
    return type(value) in (int, float) and math.isfinite(value) and now - _WINDOW <= value <= now


def _same_live_process(pid, recorded):
    if not _positive_int(pid) or type(recorded) not in (str, int, float) or not recorded:
        return False
    try:
        import psutil
        process = psutil.Process(pid)
        if not process.is_running() or process.status() == psutil.STATUS_ZOMBIE:
            return False
        fingerprint = get_process_start_time(pid)
        return bool(fingerprint and start_time_fingerprints_match(recorded, fingerprint))
    except (ImportError, OSError, TypeError, ValueError, OverflowError):
        return False
    except psutil.Error:
        return False


def _processes(home):
    path = home / 'processes.json'
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or info.st_nlink != 1
                or info.st_size > _MAX_CHECKPOINT):
            raise ValueError('unsafe process checkpoint')
        raw = stream.read(_MAX_CHECKPOINT + 1)
    if len(raw) > _MAX_CHECKPOINT or not isinstance(rows := json.loads(raw), list):
        raise ValueError('invalid process checkpoint')
    return rows


def read_waiting(home, store, parent_is_foreground, now):
    """Do not inspect task/result fields of the public delegation records."""
    parents, sources, available = set(), [], False
    try:
        coord = store.coordination
        # The native repository may materialize every running row before the local cap.
        for row in islice(coord.list_inflight_delegations(), _MAX_CANDIDATES):
            if (row.state != 'running' or not _recent(row.updated_at, now)
                    or not _recent(row.dispatched_at, now) or not parent_is_foreground(row.parent_session_id)):
                continue
            state = coord.get_delegation(delegation_id=row.delegation_id)
            if (state is not None and state.state == 'running' and state.delivery_state == 'pending'
                    and state.dispatched_at == row.dispatched_at
                    and _same_live_process(row.owner_pid, row.owner_started_at)):
                parents.add(row.parent_session_id)
                if 'delegation' not in sources:
                    sources.append('delegation')
        available = True
    except Exception:
        pass
    try:
        for item in islice(_processes(home), _MAX_CANDIDATES):
            if not isinstance(item, dict):
                continue
            parent = item.get('parent_session_id')
            sid = item.get('session_id')
            if (isinstance(sid, str) and 0 < len(sid.strip()) <= 256
                    and item.get('notify_on_complete') is True and item.get('pid_scope') == 'host'
                    and _recent(item.get('started_at'), now) and parent_is_foreground(parent)
                    and _same_live_process(item.get('pid'), item.get('host_start_time'))):
                parents.add(parent)
                if 'process' not in sources:
                    sources.append('process')
        available = True
    except (OSError, ValueError, TypeError, RecursionError):
        pass
    # Running-only coordination and a checkpoint do not cover stalling or finalizing.
    return sorted(parents), sources, 'partial' if available or parents else 'unavailable'
