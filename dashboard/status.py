"""Project owner-scoped journal evidence using the public Hermes persistence reader."""
from collections import Counter, OrderedDict
from contextlib import contextmanager
import importlib.util
from itertools import islice
from pathlib import Path
import threading
import time
from typing import NamedTuple

from gateway.status import get_running_pid_cached, resolve_gateway_liveness
from persistence_assembly import open_persistence_reader


def _sibling(name):
    spec = importlib.util.spec_from_file_location(f'sessioncrew_{name}', Path(__file__).with_name(f'{name}.py'))
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


journal = _sibling('status_journal')
waiting = _sibling('waiting_status')
_STARTED_MS = time.time_ns() // 1_000_000
_MAX_LOOKUPS = 8000
_MAX_LINEAGE = 64
_MAX_LIVE = 128
_COMPLETION_GRACE_MS = 120_000
_LEASE_MS = 300_000  # Hermes turn lease lifetime: older work without a lease has no live holder.
_HELD_MS = 60_000  # Lease-backed evidence outlives the client's 45 s row lifetime.
_RELEASE_MS = 10_000  # Hermes releases the lease just after on_session_end.
_EXCLUDED = frozenset({'subagent', 'oneshot', 'bot_room', 'internal', 'delegate'})
_BOT_CHAT_TITLE = 'Bot Chat'  # Hermes v1.0.4 bots/roster_probe.py; not a public import.


class Session(NamedTuple):
    sid: str
    source: str
    kind: str
    chain: tuple[str, ...]

    @property
    def group(self):
        return self.chain[0]


def read_chain(store, sid):
    """Compression lineage, root first, or ``()`` when Hermes returned an unusable one."""
    chain = tuple(islice(store.lineage.lineage(sid), _MAX_LINEAGE + 1))
    sound = (sid in chain and len(chain) <= _MAX_LINEAGE and all(map(journal.good_id, chain))
             and len(set(chain)) == len(chain))
    return chain if sound else ()


class Lookup:
    def __init__(self, store):
        self.store = store
        self.left = _MAX_LOOKUPS
        self.rows = {}
        self.chains = {}
        self.sessions = {}
        self.read_failed = False

    def row(self, sid):
        if not journal.good_id(sid):
            return None
        if sid not in self.rows and self.left:
            self.left -= 1
            try:
                row = self.store.sessions.list_row(sid)
                self.rows[sid] = row if row is not None and row.session_id == sid and journal.good_id(row.source) else None
            except Exception:
                self.read_failed = True
                self.rows[sid] = None
        return self.rows.get(sid)

    def chain(self, sid):
        """Compression lineage of a stored session, or ``()`` when it cannot be read."""
        if sid not in self.chains and self.row(sid) is not None and self.left:
            self.left -= 1
            try:
                self.chains[sid] = read_chain(self.store, sid)
            except Exception:
                self.read_failed = True
                self.chains[sid] = ()
        return self.chains.get(sid, ())

    def classify(self, sid):
        row = self.row(sid)
        if row is None:
            return None
        if sid not in self.sessions:
            self.sessions[sid] = self._classify(row)
        return self.sessions[sid]

    def _classify(self, row):
        sid, source = row.session_id, row.source
        if source in _EXCLUDED:
            return Session(sid, source, 'excluded', (sid,))
        chain = self.chain(sid)
        if not chain:
            return None
        try:
            members = [self.row(part) for part in chain]
            if any(part is None or part.source != source or type(part.hidden) is not bool for part in members):
                return None
            title = members[0].title
            kind = ('bot_chat' if isinstance(title, str) and title.strip() == _BOT_CHAT_TITLE else
                    'hidden' if any(part.hidden for part in members) else 'normal')
            return Session(sid, source, kind, chain)
        except Exception:
            self.read_failed = True
            return None

    def foreground(self, sid):
        row = self.row(sid)
        return row is not None and row.source not in ('subagent', 'internal', 'delegate')


@contextmanager
def reader(home):
    fingerprint = journal.native_fingerprint(home)
    with open_persistence_reader(home, patience_s=0.05, check_drift=True, record_init_error=False) as store:
        yield store, fingerprint
        if journal.native_fingerprint(home) != fingerprint:
            raise OSError('native store replaced during read')


def read_profile_meta(home):
    try:
        path = home / 'profile.yaml'
        journal._owned(path)
        with path.open('rb') as stream:
            raw = stream.read(65_537)
        if len(raw) > 65_536:
            return {}
        from ruamel.yaml import YAML
        parser = YAML(typ='safe', pure=True)
        parser.version = (1, 1)
        data = parser.load(raw.decode('utf-8-sig')) or {}
        if not isinstance(data, dict):
            return {}
        ui = data.get('ui_meta')
        bots = ui.get('hermes-bots') if isinstance(ui, dict) else None
        display = data.get('display_name')
        bot_title = bots.get('title') if isinstance(bots, dict) else None
        return {'display_name': display.strip()[:256] if isinstance(display, str) else '',
                'bot_title': bot_title.strip()[:256] if isinstance(bot_title, str) else ''}
    except Exception:
        return {}


def _gateway(home):
    try:
        result = resolve_gateway_liveness(profile_dir=home,
                                          pid_probe=lambda path: get_running_pid_cached(path, cleanup_stale=False))
        if result.running is True and result.source != 'none':
            return True, 'ok'
        if result.running is False and result.source == 'none' and not result.probe_error:
            # The public resolver conflates missing evidence with checked-down.
            # A local PID record supplies a probe target, never its own verdict.
            if journal._owned(home / 'gateway.pid'):
                return False, 'ok'
    except Exception:
        pass
    return None, 'unavailable'


def _sound(row, now):
    first, last, expiry = row['first_ms'], row['last_ms'], row['expires_ms']
    return (journal.good_id(row['sid']) and type(first) is type(last) is type(expiry) is int
            and 0 < first <= last <= now + journal.SKEW_MS)


def _ttl(row, now):
    return min(row['expires_ms'] - now, journal.TTL[row['kind']])


def _leases(store):
    try:
        return {sid for sid in islice(store.coordination.list_active_turn_lease_ids(), _MAX_LIVE + 1)
                if journal.good_id(sid)}
    except Exception:
        return set()


def _absence_known(store, leases, now):
    """Whether a lease missing from ``leases`` is really absent: a failed id read looks like an empty one."""
    if len(leases) > _MAX_LIVE:
        return False
    try:
        holders = store.coordination.list_unexpired_turn_lease_holders(now=now / 1000)
        return bool(leases) or not holders
    except Exception:  # Includes Hermes v1.0.4, which lacks the method.
        return False


def _child_ids(facts):
    return {row['child'] for row in facts if row['kind'] == 'edge' and row['state'] != 'unmatched'}


def _unfinished(facts):
    """Drop started children whose stop Hermes stamped with a later parent turn.

    ``subagent_stop`` carries the parent's turn at finish time, so a background child that outlives
    its dispatching turn leaves an open start and an unmatched stop for the same run.
    """
    stops = {}
    for row in facts:
        if row['kind'] == 'edge' and row['state'] == 'unmatched':
            run = row['epoch'], row['parent'], row['child']
            stops[run] = max(stops.get(run, 0), row['first_ms'])
    return [row for row in facts if row['kind'] != 'edge' or row['state'] != 'open'
            or row['first_ms'] > stops.get((row['epoch'], row['parent'], row['child']), 0)]


def _live(j, store, lookup, now, started, background):
    """Project open facts; ``background`` lists waiting parents, or is ``None`` when unavailable."""
    known_children = _child_ids(j.facts)
    leases = _leases(store)
    absence_known = _absence_known(store, leases, now)
    canonical, last_turn, newest, hands = {}, {}, {}, {}
    turns, child_turns, children, explained = {}, {}, [], set()
    partial = {kind for kind in ('turns', 'prompts', 'children') if j.meta['gap_epoch']}

    def held(sid):
        return leases.intersection(lookup.chain(sid) or (sid,)) if leases else set()

    def fresh(row):
        return row['last_ms'] >= started and row['expires_ms'] > now

    def lapsed(row):
        return absence_known and now - row['last_ms'] > _LEASE_MS

    def settle(row, sid, over):
        """TTL of live work, 0 when it is over, ``None`` when neither is certain."""
        ttl = max(_ttl(row, now) if fresh(row) else 0, _HELD_MS if held(sid) else 0)
        return ttl or (0 if over else None)

    opened, uncertain = [], set()
    for row in _unfinished(j.facts):
        if not _sound(row, now):
            partial.update(('turns', 'prompts', 'children'))
            continue
        kind, sid, first = row['kind'], row['sid'], row['first_ms']
        if kind == 'prompt':
            canonical[sid] = max(canonical.get(sid, 0), row['last_ms'])
        if kind == 'turn':
            if row['state'] not in ('unmatched', 'conflict'):
                last_turn[sid] = max(last_turn.get(sid, 0), first)
            for part in {sid, row['end_sid'] or sid}:
                newest[part] = max(newest.get(part, 0), first)
                if row['state'] != 'open' and now - row['last_ms'] <= _RELEASE_MS:
                    explained |= held(part)
        if row['state'] == 'open':
            opened.append(row)

    for row in opened:
        sid = row['sid']
        if row['kind'] != 'turn' or row['first_ms'] < newest[sid]:
            continue  # A session runs one turn at a time, so a later one ended this one.
        ttl = settle(row, sid, lapsed(row) and lookup.chain(sid))
        if not ttl:
            if ttl is None:
                partial.add('turns')
                uncertain.add(sid)
            continue
        explained |= held(sid)
        stored = lookup.row(sid)
        if row['is_child'] or sid in known_children or (stored and stored.source == 'subagent'):
            child_turns[sid] = max(child_turns.get(sid, 0), ttl)
            continue
        info = lookup.classify(sid)
        if info is None:
            partial.add('turns')
            continue
        # Skipped completion sources can still provide positive foreground evidence (e.g. oneshot).
        if stored.source in ('internal', 'delegate'):
            continue
        prev = turns.get(sid)
        if prev is None or ttl > prev['ttl_ms']:
            turns[sid] = {'sid': sid, 'group': info.group, 'phase': 'working', 'ttl_ms': ttl}
    # Only an opted-in, gap-free journal that explains every lease shows that nothing else runs.
    if not j.meta['observing'] or leases - explained or len(leases) > _MAX_LIVE:
        partial.add('turns')

    edges = {}
    for row in opened:
        kind, sid = row['kind'], row['sid']
        if kind in ('prompt', 'human'):
            if row['first_ms'] < last_turn.get(sid, 0) and not fresh(row):
                continue  # The lease belongs to a later turn than the one that asked.
            ttl = settle(row, sid, lapsed(row) and lookup.chain(sid))
            if not ttl:
                if ttl is None:
                    partial.add('prompts')
                continue
            if sid in known_children or not lookup.foreground(sid):
                partial.add('prompts')
                continue
            if kind == 'human' and (row['first_ms'] < last_turn.get(sid, 0) or
                    (sid in canonical and canonical[sid] >= last_turn.get(sid, 0))):
                continue
            hands[sid] = max(ttl, hands.get(sid, 0))
        elif kind == 'edge':
            parent, child, tag = row['parent'], row['child'], row['subagent_hash']
            if not all(map(journal.good_id, (parent, child, tag))):
                partial.add('children')
                continue
            # Without a turn since this start, the child may still be queued behind its parent.
            began = newest.get(child, 0) >= row['first_ms']
            over = child not in uncertain and (began or (
                lapsed(row) and not held(parent) and background is not None
                and background.isdisjoint((parent, *lookup.chain(parent)))))
            ttl = settle(row, child, over)
            if child in child_turns:
                ttl = max(ttl or 0, child_turns[child])
            if ttl:
                edges.setdefault(child, []).append((row, ttl))
            elif ttl is None:
                partial.add('children')
    for child, candidates in edges.items():
        seen, current, bound = {child}, child, journal.CHILD_MS
        for _ in range(16):
            match = edges.get(current, ())
            if len(match) != 1:
                break
            edge, ttl = match[0]
            bound = min(bound, ttl)
            parent = edge['parent']
            if parent in seen:
                break
            seen.add(parent)
            if lookup.foreground(parent) and parent not in known_children:
                item, _ = candidates[0]
                if child in child_turns:
                    bound = min(bound, child_turns[child])
                children.append({'parent_sid': item['parent'], 'child_sid': child,
                                 'subagent_hash': item['subagent_hash'],
                                 'phase': 'working' if child in child_turns or held(child) else 'starting',
                                 'ttl_ms': bound})
                break
            current = parent
        else:
            partial.add('children')
            continue
        if not children or children[-1]['child_sid'] != child:
            partial.add('children')
    if child_turns.keys() - {item['child_sid'] for item in children}:
        partial.add('children')  # A running child that no edge places must not look idle.
    if len(turns) > _MAX_LIVE:
        partial.add('turns')
    if len(hands) > _MAX_LIVE:
        partial.add('prompts')
    if len(children) > _MAX_LIVE:
        partial.add('children')
    return (list(turns.values())[:_MAX_LIVE], [{'sid': sid, 'ttl_ms': ttl} for sid, ttl in hands.items()][:_MAX_LIVE],
            children[:_MAX_LIVE], {k: 'partial' if k in partial else 'ok' for k in ('turns', 'prompts', 'children')})


def _last_activity(j, now):
    """Latest recorded activity in the retained journal snapshot, or ``None``."""
    times = [row['last_ms'] for row in j.facts] + [row['terminal_ms'] for row in j.ends]
    times = [value for value in times if type(value) is int and 0 < value <= now + journal.SKEW_MS]
    return max(times, default=None)


def _stored_activity(store, now):
    """Hermes's own latest session activity, or ``None`` when it has none or cannot be read.

    A quiet journal does not date the last work: it may be new, or its hooks may not be loaded yet.
    """
    try:
        from persistence.conversation.sessions import RecentBrowseQuery
        latest = store.sessions.list_recent_sessions(RecentBrowseQuery(limit=1, timeout_seconds=.25))
        value = int(latest[0].last_active * 1000)
        return value if 0 < value <= now + journal.SKEW_MS else None
    except Exception:
        return None


def status_row(name, home, source_id, server_epoch, now):
    online, gateway_coverage = _gateway(home)
    dataset = last_activity = None
    turns, hands, children, parents, sources = [], [], [], [], []
    coverage = dict.fromkeys(('turns', 'prompts', 'children', 'background'), 'unavailable')
    coverage['gateway'] = gateway_coverage
    try:
        with reader(home) as (store, fingerprint):
            lookup = Lookup(store)
            journal_view = journal.read_snapshot(home, now, live=True)
            if journal_view is not None and journal_view.meta['fingerprint'] != fingerprint:
                journal_view = None
            children_seen = _child_ids(journal_view.facts) if journal_view is not None else set()
            parents, sources, coverage['background'] = waiting.read_waiting(
                home, store, lambda sid: journal.good_id(sid) and sid not in children_seen
                and lookup.foreground(sid), now / 1000)
            if journal_view is not None:
                turns, hands, children, observed = _live(
                    journal_view, store, lookup, now, _STARTED_MS,
                    None if coverage['background'] == 'unavailable' else set(parents))
                coverage.update(observed)
                dataset = journal_view.meta['dataset_id']
                last_activity = _last_activity(journal_view, now) or _stored_activity(store, now)
    except Exception:
        dataset = last_activity = None
        turns, hands, children, parents, sources = [], [], [], [], []
        coverage.update(dict.fromkeys(('turns', 'prompts', 'children', 'background'), 'unavailable'))
    busy = bool(turns)
    authoritative = (coverage['background'] != 'unavailable' and
                     all(coverage[kind] == 'ok' for kind in ('gateway', 'turns', 'prompts', 'children')))
    state = ('working' if busy else 'waiting' if parents
             else 'idle' if authoritative and online is True and not hands and not children
             else 'online_unobserved' if online is True
             else 'offline' if online is False and not hands and not children else 'unknown')
    return {'profile': name, 'online': online is not False, 'state': state, 'busy': True if busy else None,
            'active_turn': True if busy else None, 'idle_since': None, 'last_session_activity': None,
            'status_observation': None, 'shared_gateway_observation': None, 'oneshot_activity': None,
            'updated_at': None, 'waiting': bool(parents), 'waiting_count': len(parents), 'waiting_sources': sources,
            **read_profile_meta(home), 'evidence_version': 3, 'authoritative': authoritative,
            'source_id': source_id, 'server_epoch': server_epoch, 'dataset_id': dataset,
            'last_activity_ms': last_activity, 'as_of_ms': now, 'coverage': coverage, 'turns': turns, 'hands': hands,
            'children': children, 'background_parents': parents}


# A blocked old row may recover while the server lives. Once we tell clients
# to baseline past it, never go back within the process; the client also fences
# cursor rollback across process restarts. The dashboard never writes journals.
_gap_lock = threading.Lock()
_gap_floors = OrderedDict()


def _floor(dataset, proposed=0, high=0):
    with _gap_lock:
        previous = _gap_floors.get(dataset, (0, 0))
        value = (proposed, high) if proposed > previous[0] else previous
        if value[0]:
            _gap_floors[dataset] = value
            _gap_floors.move_to_end(dataset)
            if len(_gap_floors) > 256:
                _gap_floors.popitem(last=False)
        return value


def _completion(candidate, lookup, now):
    end, start, seq = candidate['session_id'], candidate['start_sid'], candidate['seq']
    if candidate['outcome'] == 'excluded':
        return {'seq': seq, 'excluded': True}
    if (candidate['outcome'] != 'completed' or not journal.good_id(candidate['turn_hash'])
            or type(candidate['terminal_ms']) is not int or candidate['terminal_ms'] > now + journal.SKEW_MS):
        return None
    infos = lookup.classify(start), lookup.classify(end)
    if any(info is not None and info.kind == 'excluded' for info in infos):
        return {'seq': seq, 'excluded': True}
    left, right = infos
    if left is None or right is None:
        return None
    if left.group != right.group or left.source != right.source or start not in right.chain or end not in left.chain:
        return {'seq': seq, 'excluded': True}
    return {'seq': seq, 'turn_hash': candidate['turn_hash'], 'session_id': end, 'group': right.group,
            'session_source': right.source, 'session_kind': right.kind, 'outcome': 'completed'}


def completion_row(name, home, now, limit):
    base = {'profile': name, 'status': 'unavailable', 'dataset_id': None,
            'gap_epoch': 0, 'pruned_through': 0, 'high_water': 0, 'rows': []}
    view = journal.read_snapshot(home, now)
    if view is None:
        return base
    meta = view.meta
    dataset = meta['dataset_id']
    try:
        with reader(home) as (store, fingerprint):
            if meta['fingerprint'] != fingerprint:
                return base
            lookup = Lookup(store)
            floor, gap_high = _floor(dataset)
            low = max(meta['pruned_through'], floor)
            prefix, expected, phase = [], low + 1, 'ok'
            for candidate in view.ends:
                seq = candidate['seq']
                if seq <= low:
                    continue
                if seq != expected or len(prefix) >= limit:
                    phase = 'partial'
                    break
                row = _completion(candidate, lookup, now)
                if row is None:
                    if (candidate['terminal_ms'] > now - _COMPLETION_GRACE_MS or
                            not lookup.left or lookup.read_failed):
                        phase = 'partial'
                        break
                    floor, gap_high = _floor(dataset, seq, meta['high_water'])
                    low, prefix = floor, []
                    expected = floor
                else:
                    prefix.append(row)
                expected += 1
            if low > meta['high_water']:
                # A concurrent request found a gap in a newer journal snapshot.
                return base
            high = low + len(prefix)
            if phase == 'ok' and high != meta['high_water']:
                phase = 'partial'
            if floor > meta['pruned_through'] and high <= gap_high:
                # Use an empty baseline while the fresh suffix is incomplete.
                if high != meta['high_water']:
                    high, prefix = low, []
                phase = 'gap'
            return {**base, 'status': phase, 'dataset_id': dataset, 'gap_epoch': meta['gap_epoch'],
                    'pruned_through': low, 'high_water': high, 'rows': prefix}
    except Exception:
        return base
