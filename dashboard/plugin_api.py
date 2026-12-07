"""SessionCrew's optional profile-authorized metadata and folder API.

No transcript, title, prompt, tool arguments, or raw result data is selected.
This is a bounded *snapshot*, not an ordered completion-time event log.
"""
from pathlib import Path
import importlib.util
import hashlib
from functools import lru_cache
from itertools import islice
import re
import sqlite3
import uuid
import time
import math
import json
import os
import sys
import stat
try:
    import fcntl
except ImportError:
    fcntl = None
from collections import defaultdict
from contextlib import closing

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field, StrictStr
from hermes_constants import get_default_hermes_root, get_hermes_home

_evidence_spec = importlib.util.spec_from_file_location('sessioncrew_evidence', Path(__file__).with_name('waiting_status.py'))
assert _evidence_spec is not None and _evidence_spec.loader is not None
_evidence = importlib.util.module_from_spec(_evidence_spec)
_evidence_spec.loader.exec_module(_evidence)

router = APIRouter()
_PROFILE = re.compile(r'^[a-z0-9][a-z0-9_-]{0,63}$')
MAX_ROWS = 2000
MAX_PROFILES = 128
SERVER_EPOCH = uuid.uuid4().hex


class FolderRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    parts: list[StrictStr] = Field(default_factory=list, max_length=64)
    path: StrictStr | None = Field(default=None, max_length=4096)
    after: StrictStr | None = Field(default=None, max_length=255)
    limit: int = Field(default=50, ge=1, le=100, strict=True)


class FolderCreateRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    parts: list[StrictStr] = Field(default_factory=list, max_length=64)
    path: StrictStr | None = Field(default=None, max_length=4096)
    name: StrictStr
    root_id: StrictStr
    parent_id: StrictStr


class IdeaRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    path: StrictStr = Field(max_length=4096)
    root_id: StrictStr = Field(max_length=128)
    directory_id: StrictStr = Field(max_length=128)
    runtime_id: StrictStr = Field(max_length=128)
    project_id: StrictStr = Field(min_length=1, max_length=255)
    owner: StrictStr = Field(min_length=1, max_length=255)
    content: StrictStr = Field(max_length=65536)
    parts: list[StrictStr] = Field(default_factory=list, max_length=0)


class RowOwnerRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    ids: list[StrictStr] = Field(max_length=200)


class RecentActivityRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    profile: StrictStr = Field(pattern=r'^[a-z0-9][a-z0-9_-]{0,63}$')
    ids: list[StrictStr] = Field(max_length=400)


def folder_root():
    """Resolve the process's fleet root without importing private host helpers."""
    suffix = os.environ.get('HERMES_DATA_DIR_SUFFIX', '')
    if sys.platform == 'win32':
        base = Path(os.environ.get('LOCALAPPDATA', '').strip() or Path.home() / 'AppData' / 'Local')
        native = base / ('hermes' + suffix)
    else:
        native = Path.home() / ('.hermes' + suffix)
    raw = os.environ.get('HERMES_HOME', '').strip()
    if not raw:
        return native
    home = Path(os.path.expandvars(os.path.expanduser(raw)))
    if not home.is_absolute():
        raise ValueError('HERMES_HOME must be absolute')
    try:
        home.resolve().relative_to(native.resolve())
        return native
    except ValueError:
        return home.parent.parent if home.parent.name == 'profiles' else home


def _folder_component(name):
    return (isinstance(name, str) and name not in ('', '.', '..') and
            '/' not in name and '\\' not in name and '\x00' not in name and
            len(name) <= 255 and not any(0xD800 <= ord(c) <= 0xDFFF for c in name))


@router.post('/folders')
def browse_folders(request: FolderRequest):
    """Folder names only on the backend filesystem; Hermes is the start."""
    return _folder_operation(request)


@router.post('/folders/mkdir')
def create_folder(request: FolderCreateRequest):
    return _folder_operation(request)


@router.post('/folders/idea')
async def save_idea(request: Request):
    # Bound the raw request before parsing, including malformed UTF-8 and JSON.
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 262144:
            raise HTTPException(status_code=413, detail='idea request too large')
    try:
        body = IdeaRequest.model_validate_json(bytes(raw))
        content = body.content.encode('utf-8', 'strict')
        if len(content) > 65536 or not body.content.strip():
            raise ValueError('invalid content')
    except (ValueError, UnicodeError):
        raise HTTPException(status_code=400, detail='invalid idea request') from None
    return await run_in_threadpool(_folder_operation, body)


def _save_idea_at(directory_fd, target, directory_info, content):
    if fcntl is None:
        raise HTTPException(status_code=503, detail='safe idea saving unavailable')
    # Serialize writers and idempotence checks made by this backend, including
    # separate workers. Never truncate or replace a pre-existing file.
    try:
        fcntl.flock(directory_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise HTTPException(status_code=409, detail='directory busy; retry idea save') from None
    try:
        try:
            file_fd = os.open('IDEA.md', os.O_RDWR | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=directory_fd)
            created = True
        except FileExistsError:
            file_fd = os.open('IDEA.md', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory_fd)
            created = False
        try:
            info = os.fstat(file_fd)
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                raise HTTPException(status_code=409, detail='existing IDEA.md is unsafe; not overwritten')
            if created:
                view = memoryview(content)
                while view:
                    n = os.write(file_fd, view)
                    if not n:
                        raise OSError('short write')
                    view = view[n:]
                os.fsync(file_fd)
                os.lseek(file_fd, 0, os.SEEK_SET)
            actual = os.read(file_fd, 65537)
            if actual != content:
                if created:
                    raise OSError('idea readback mismatch')
                raise HTTPException(status_code=409, detail='IDEA.md exists with different content; not overwritten')
            # Re-open the complete directory path without following symlinks.
            flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
            check = os.open(target.anchor, flags)
            try:
                for part in target.parts[1:]:
                    next_fd = os.open(part, flags, dir_fd=check)
                    os.close(check)
                    check = next_fd
                checked = os.fstat(check)
                current = os.stat('IDEA.md', dir_fd=check, follow_symlinks=False)
                if ((checked.st_dev, checked.st_ino) != (directory_info.st_dev, directory_info.st_ino) or
                    (current.st_dev, current.st_ino, current.st_nlink) != (info.st_dev, info.st_ino, 1)):
                    raise OSError('directory or file changed')
            finally:
                os.close(check)
            return {'status': 'saved', 'path': str(target / 'IDEA.md')}
        finally:
            os.close(file_fd)
    except HTTPException:
        raise
    except OSError:
        raise HTTPException(status_code=409, detail='IDEA.md save outcome unknown; inspect before retry') from None
    finally:
        fcntl.flock(directory_fd, fcntl.LOCK_UN)


def _folder_operation(request):
    creating = isinstance(request, FolderCreateRequest)
    saving = isinstance(request, IdeaRequest)

    if creating and not _folder_component(request.name):
        raise HTTPException(status_code=400, detail='invalid folder component')
    if any(not _folder_component(part) for part in request.parts) or (not creating and not saving and request.after is not None and not _folder_component(request.after)):
        raise HTTPException(status_code=400, detail='invalid folder component')
    requested_path = request.path
    if requested_path is not None:
        if (request.parts or not requested_path.startswith('/') or
                '\\' in requested_path or '\x00' in requested_path or
                (requested_path != '/' and any(not _folder_component(part) for part in requested_path[1:].split('/')))):
            raise HTTPException(status_code=400, detail='invalid folder path')
    if not hasattr(os, 'O_NOFOLLOW') or not hasattr(os, 'O_DIRECTORY'):
        raise HTTPException(status_code=503, detail='safe folder browsing unavailable')
    try:
        root = Path(os.path.abspath(folder_root()))
        if root == Path(root.anchor) or root == Path.home().absolute():
            raise HTTPException(status_code=403, detail='unsafe Hermes root')
        flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
        # Open each ancestor relative to an already-open directory, never by a
        # checked-then-reopened pathname. Reject symlinks even in ancestors.
        fd = os.open(root.anchor, flags)
        try:
            for component in root.parts[1:]:
                new_fd = os.open(component, flags, dir_fd=fd)
                os.close(fd)
                fd = new_fd
            info = os.fstat(fd)
            # Also reject an alias or renamed directory with the identity of
            # home or filesystem root, not just their lexical pathnames.
            protected = (os.stat(Path.home()), os.stat(root.anchor))
            if any((info.st_dev, info.st_ino) == (s.st_dev, s.st_ino) for s in protected):
                raise HTTPException(status_code=403, detail='unsafe Hermes root')
            # Match the pre-existing endpoints' per-profile runtime boundary.
            home = get_hermes_home().resolve()
            if home not in {path.resolve() for _, path in _profile_homes(root)}:
                raise HTTPException(status_code=403, detail='SessionCrew runtime outside profile inventory')
            root_id = _identity(f'{root.absolute()}:{info.st_dev}:{info.st_ino}')
            runtime_id = _identity(f'{SERVER_EPOCH}:{home}')
            if requested_path is not None:
                next_fd = os.open(root.anchor, flags)
                os.close(fd)
                fd = next_fd
                components = [] if requested_path == '/' else requested_path[1:].split('/')
            else:
                components = request.parts
            for component in components:
                new_fd = os.open(component, flags, dir_fd=fd)
                os.close(fd)
                fd = new_fd
            parent_info = os.fstat(fd)
            directory_id = _identity(f'{parent_info.st_dev}:{parent_info.st_ino}')
            if saving:
                if (request.root_id != root_id or request.directory_id != directory_id or
                        request.runtime_id != runtime_id):
                    raise HTTPException(status_code=409, detail='runtime or directory identity changed')
                target = Path(requested_path)
                # Never write into Hermes management or common credential trees.
                protected_names = {'.ssh', '.gnupg', '.aws', '.azure', '.config', '.kube', '.docker', 'credentials'}
                if (any(part.lower() in protected_names for part in target.parts) or
                    any(target == Path.home() / name or Path.home() / name in target.parents
                        for name in ('.hermes', '.hermes-dev'))):
                    raise HTTPException(status_code=403, detail='protected directory')
                if target == root or root in target.parents:
                    raise HTTPException(status_code=403, detail='Hermes management directory')
                result = _save_idea_at(fd, target, parent_info, request.content.encode('utf-8'))
                return {**result, 'project_id': request.project_id, 'owner': request.owner}
            if creating:
                if request.root_id != root_id or request.parent_id != directory_id:
                    raise HTTPException(status_code=409, detail='directory identity changed')
                try:
                    os.mkdir(request.name, dir_fd=fd)
                except FileExistsError as exc:
                    raise HTTPException(status_code=409, detail='folder already exists') from exc
                # From this point any error is an unknown outcome to the caller:
                # mkdir may have succeeded and MUST NOT be silently retried.
                child_fd = os.open(request.name, flags, dir_fd=fd)
                try:
                    child_info = os.fstat(child_fd)
                    with os.scandir(fd) as entries:
                        names = [entry.name for entry in entries if entry.inode() == child_info.st_ino and entry.is_dir(follow_symlinks=False)]
                    if len(names) != 1 or not _folder_component(names[0]):
                        raise OSError('created folder identity unavailable')
                    # A concurrent rename may invalidate the selected pathname.
                    # Do not report success unless both parent and child still
                    # resolve to the objects we operated on. This is a check,
                    # not an atomic containment or future-stability guarantee.
                    verify_fd = os.open(root.anchor, flags)
                    try:
                        target = (Path(requested_path) if requested_path is not None else root.joinpath(*request.parts))
                        for component in target.parts[1:]:
                            next_fd = os.open(component, flags, dir_fd=verify_fd)
                            os.close(verify_fd)
                            verify_fd = next_fd
                        verified = os.fstat(verify_fd)
                        if (verified.st_dev, verified.st_ino) != (parent_info.st_dev, parent_info.st_ino):
                            raise OSError('parent moved; creation result unknown')
                        checked_fd = os.open(names[0], flags, dir_fd=verify_fd)
                        try:
                            checked = os.fstat(checked_fd)
                            if (checked.st_dev, checked.st_ino) != (child_info.st_dev, child_info.st_ino):
                                raise OSError('child changed; creation result unknown')
                        finally:
                            os.close(checked_fd)
                    finally:
                        os.close(verify_fd)
                    return {'root_id': root_id, 'parent_id': directory_id, 'name': names[0],
                            'path': str(target / names[0]),
                            'directory_id': _identity(f'{child_info.st_dev}:{child_info.st_ino}')}
                finally:
                    os.close(child_fd)
            names = []
            with os.scandir(fd) as entries:
                for entry in entries:
                    if entry.is_dir(follow_symlinks=False):
                        if not _folder_component(entry.name):
                            raise HTTPException(status_code=422, detail='unsupported directory name')
                        names.append(entry.name)
            names.sort()
            page = [name for name in names if request.after is None or name > request.after][:request.limit + 1]
            more = len(page) > request.limit
            page = page[:request.limit]
            return {'root': str(root.absolute()), 'root_id': root_id, 'runtime_id': runtime_id, 'parts': request.parts,
                    'path': requested_path if requested_path is not None else str(root.joinpath(*request.parts)),
                    'directories': page, 'next_after': page[-1] if more else None,
                    'directory_id': directory_id,
                    'scope': 'gateway-filesystem' if requested_path is not None else 'gateway-hermes-root'}
        finally:
            os.close(fd)
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail='folder missing') from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail='folder access denied') from exc
    except OSError as exc:
        raise HTTPException(status_code=403, detail='folder unavailable or symlink refused') from exc


def _identity(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def _profile_homes(root: Path):
    yield 'default', root
    profiles = root / 'profiles'
    try:
        entries = sorted(profiles.iterdir(), key=lambda p: p.name)
    except FileNotFoundError:
        return
    for entry in entries:
        if entry.name != 'default' and _PROFILE.fullmatch(entry.name) and entry.is_dir():
            try:
                if entry.resolve().is_relative_to(profiles.resolve()):
                    yield entry.name, entry
            except OSError:
                continue


def _row_owner_homes(root: Path):
    """Fail closed on every unsupported entry instead of skipping a possible profile."""
    yield 'default', root
    profiles = root / 'profiles'
    if profiles.is_symlink():
        raise OSError('symlinked profile inventory')
    try:
        entries = sorted(profiles.iterdir(), key=lambda p: p.name)
    except FileNotFoundError:
        return
    for entry in entries:
        # Finder metadata is not a profile; never exempt a directory or link.
        if entry.name == '.DS_Store' and not entry.is_symlink() and entry.is_file():
            continue
        if (entry.name == 'default' or not _PROFILE.fullmatch(entry.name)
                or entry.is_symlink() or not entry.is_dir()):
            raise OSError('unsupported profile inventory entry')
        yield entry.name, entry


def _row_owner_details(root: Path, ids: list[str]):
    """Only unique membership in the strict inventory proves ownership."""
    if any(not sid or len(sid) > 256 for sid in ids):
        return {}, {}
    try:
        homes = list(islice(_row_owner_homes(root), MAX_PROFILES + 1))
        if len(homes) > MAX_PROFILES:
            return {}, {}
        found = defaultdict(list)
        for name, home in homes:
            db = (home / 'state.db').resolve(strict=True)
            if not db.is_relative_to(root.resolve()):
                return {}, {}
            conn = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True, timeout=1)
            try:
                conn.execute('PRAGMA query_only=ON')
                for sid in ids:
                    row = conn.execute('SELECT source FROM sessions WHERE id=? LIMIT 1', (sid,)).fetchone()
                    if row is not None:
                        found[sid].append((name, row[0]))
            finally:
                conn.close()
        unique = {sid: values[0] for sid, values in found.items() if len(values) == 1}
        return ({sid: value[0] for sid, value in unique.items()},
                {sid: value[1] for sid, value in unique.items() if isinstance(value[1], str) and value[1]})
    except (OSError, sqlite3.Error):
        return {}, {}


def row_owners(root: Path, ids: list[str]):
    return _row_owner_details(root, ids)[0]


@router.post('/row-owners')
def row_owners_endpoint(request: RowOwnerRequest):
    root = get_default_hermes_root()
    try:
        if get_hermes_home().resolve() not in {path.resolve() for _, path in _profile_homes(root)}:
            raise HTTPException(status_code=403, detail='SessionCrew runtime outside profile inventory')
        owners, sources = _row_owner_details(root, request.ids)
        return {'owners': owners, 'sources': sources}
    except OSError as exc:
        raise HTTPException(status_code=503, detail='profile inventory unavailable') from exc


# Hermes' canonical per-profile Bot Chat is identified by this exact title (bots.roster_probe.BOT_CHAT_TITLE).
BOT_CHAT_TITLE = 'Bot Chat'
_KIND_DEPTH = 64
_KIND_LOOKUPS = 4 * MAX_ROWS  # primary-key reads per profile snapshot; beyond this rows classify as None
_KIND_COLUMNS = ('id', 'source', 'parent_session_id', 'end_reason', 'model_config', 'title', 'hidden')


def _compression_parent(row, parent):
    """Mirror Hermes' compression-continuation rule: the parent ended by compression and the
    child is not an explicit branch/delegate/reset/tool fork of it."""
    if parent is None or parent['end_reason'] != 'compression' or row['source'] == 'tool':
        return False
    cfg = row['model_config']
    try:
        cfg = json.loads(cfg) if isinstance(cfg, str) else cfg
    except (ValueError, TypeError):
        return True
    return not (isinstance(cfg, dict) and row['parent_session_id'] in
                (cfg.get('_branched_from'), cfg.get('_delegate_from'), cfg.get('_reset_from')))


def _session_kinds(conn, session_ids):
    """Read-only presentation class per session id: 'bot_chat' for the canonical Bot Chat
    compression lineage (root titled exactly 'Bot Chat'), 'hidden' for any other lineage
    containing a hidden row (group-chat plumbing), else None. Older schemas without the
    columns, unresolved walks and exhausted budgets classify as None (unchanged behaviour)."""
    try:
        columns = {r[1] for r in conn.execute('PRAGMA table_info(sessions)')}
    except sqlite3.Error:
        return {}
    if not set(_KIND_COLUMNS) <= columns:
        return {}
    select = 'SELECT ' + ','.join(_KIND_COLUMNS) + ' FROM sessions WHERE id=? LIMIT 1'
    rows, kinds, budget = {}, {}, [_KIND_LOOKUPS]

    def fetch(sid):
        if sid not in rows:
            if budget[0] <= 0:
                raise LookupError('lineage lookup budget exhausted')
            budget[0] -= 1
            found = conn.execute(select, (sid,)).fetchone()
            rows[sid] = None if found is None else dict(zip(_KIND_COLUMNS, found))
        return rows[sid]

    for sid in dict.fromkeys(session_ids):
        if sid in kinds:
            continue
        chain = []
        try:
            current = fetch(sid)
            while current is not None and len(chain) < _KIND_DEPTH:
                chain.append(current)
                parent_id = current['parent_session_id']
                parent = fetch(parent_id) if parent_id and parent_id not in (r['id'] for r in chain) else None
                if not _compression_parent(current, parent):
                    break
                current = parent
            else:
                if current is not None:
                    chain = []  # depth exceeded: unknown
        except LookupError:
            chain = []
        if not chain:
            kinds[sid] = None
            continue
        if chain[-1]['title'] == BOT_CHAT_TITLE:
            kinds[sid] = 'bot_chat'
        elif any(r['hidden'] for r in chain):
            kinds[sid] = 'hidden'
        else:
            kinds[sid] = None
    return kinds


def _read_profile(root: Path, name: str, home: Path, limit: int):
    db = home / 'state.db'
    try:
        resolved = db.resolve(strict=True)
        if not resolved.is_relative_to(root.resolve()):
            raise OSError('database outside root')
        stat = resolved.stat()
        database_id = _identity(f'{resolved}:{stat.st_dev}:{stat.st_ino}')
        conn = sqlite3.connect(resolved.as_uri() + '?mode=ro', uri=True, timeout=1)
        try:
            conn.execute('PRAGMA query_only=ON')
            conn.execute('BEGIN')
            # A subagent's completion is not the owning profile's turn.
            where = " FROM session_admissions a JOIN sessions s ON s.id=a.target_session_id WHERE s.source != 'subagent'"
            count, high = conn.execute('SELECT count(*), coalesce(max(a.seq),0)' + where).fetchone()
            rows = conn.execute('SELECT a.seq,a.admission_id,a.target_session_id,a.status,a.outcome,a.generation,s.source' + where + ' ORDER BY a.seq DESC LIMIT ?', (limit,)).fetchall()
            kinds = _session_kinds(conn, [row[2] for row in rows])
        finally:
            conn.close()
        fields = ('seq', 'admission_id', 'session_id', 'status', 'outcome', 'generation', 'session_source')
        return {'profile': name, 'status': 'ok', 'database_id': database_id, 'high_water': high, 'truncated': count > limit,
                'rows': [{**dict(zip(fields, row)), 'session_kind': kinds.get(row[2])} for row in reversed(rows)]}
    except (OSError, sqlite3.Error):
        return {'profile': name, 'status': 'unavailable', 'high_water': None, 'truncated': None, 'rows': []}


_ACTIVITY_LIMIT = 20000


def _activity_rows(root, home):
    try:
        db = (home / 'state.db').resolve(strict=True)
        if not db.is_relative_to(root.resolve()):
            raise OSError('database outside root')
        stat = db.stat()
        identity = (stat.st_dev, stat.st_ino)
        conn = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True, timeout=1)
        try:
            conn.execute('PRAGMA query_only=ON')
            conn.execute('BEGIN')
            sessions = conn.execute('SELECT id,source,parent_session_id,end_reason,model_config FROM sessions LIMIT ?', (_ACTIVITY_LIMIT + 1,)).fetchall()
            leases = conn.execute('SELECT conversation_id,holder,acquired_at,expires_at FROM session_turn_leases LIMIT ?', (_ACTIVITY_LIMIT + 1,)).fetchall()
        finally:
            conn.close()
        if len(sessions) > _ACTIVITY_LIMIT or len(leases) > _ACTIVITY_LIMIT:
            return None
        return identity, {r[0]: r for r in sessions}, leases
    except (OSError, sqlite3.Error):
        return None


def _oneshot_activity(root: Path, home: Path):
    """A positive, owner-bound observation; absence says nothing about idle."""
    try:
        expected = root.resolve() / (Path('profiles') / home.name if home != root else Path()) / 'state.db'
        db = (home / 'state.db').resolve(strict=True)
        if db != expected or db.stat().st_nlink != 1:
            return None
        with closing(sqlite3.connect(db.as_uri() + '?mode=ro', uri=True, timeout=0.2)) as conn:
            rows = conn.execute("""SELECT l.holder, l.acquired_at, l.expires_at
                FROM session_turn_leases l JOIN sessions s ON s.id=l.conversation_id
                WHERE s.source='oneshot' AND s.ended_at IS NULL AND l.expires_at > ? LIMIT 65""",
                (time.time(),)).fetchall()
    except (OSError, sqlite3.Error):
        return None
    if len(rows) > 64:
        return None
    observed = time.time()
    expires = max((end for holder, acquired, end in rows if _evidence.lease_reason(holder, acquired, end, observed) is None), default=0)
    return {'observed_at': observed, 'expires_at': expires} if expires > time.time() else None


def _lineage_root(session_id, sessions):
    seen = set()
    while True:
        if session_id in seen or session_id not in sessions:
            return None
        seen.add(session_id)
        _, source, parent, _, config = sessions[session_id]
        if not parent or source == 'tool':
            return session_id
        try:
            cfg = json.loads(config) if isinstance(config, str) else config
        except (ValueError, TypeError):
            return None
        if isinstance(cfg, dict) and parent in (cfg.get('_branched_from'), cfg.get('_delegate_from'), cfg.get('_reset_from')):
            return session_id
        previous = sessions.get(parent)
        if previous is None:
            return None
        if previous[3] != 'compression':
            return session_id
        session_id = parent


@router.post('/recent-activity')
def recent_activity(request: RecentActivityRequest):
    root = get_default_hermes_root()
    try:
        homes = dict(_profile_homes(root))
        if get_hermes_home().resolve() not in {p.resolve() for p in homes.values()}:
            raise HTTPException(status_code=403, detail='runtime outside profile inventory')
        home = homes.get(request.profile)
        if home is None:
            raise HTTPException(status_code=404, detail='profile unavailable')
        db = (home / 'state.db').resolve(strict=True)
        if (not db.is_relative_to(root.resolve()) or not db.is_relative_to(home.resolve())
                or any(name != request.profile and name != 'default' and db.is_relative_to(other.resolve())
                       for name, other in homes.items())):
            raise OSError('database outside selected profile')
        conn = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True, timeout=1)
        try:
            conn.execute('PRAGMA query_only=ON')
            rows = conn.execute('SELECT id,source,parent_session_id,end_reason,model_config,last_activity_at FROM sessions LIMIT ?', (_ACTIVITY_LIMIT + 1,)).fetchall()
        finally:
            conn.close()
        if len(rows) > _ACTIVITY_LIMIT:
            raise OSError('session inventory exceeds limit')
        sessions = {r[0]: r[:5] for r in rows}
        roots = {sid: _lineage_root(sid, sessions) for sid in sessions}
        times = {}
        for sid, _, _, _, _, value in rows:
            lineage = roots[sid]
            if lineage is not None and isinstance(value, (int, float)) and math.isfinite(value) and value > 0:
                times[lineage] = max(times.get(lineage, 0), value)
        return {'profile': request.profile, 'activity': {sid: times.get(roots.get(sid)) for sid in request.ids}}
    except (OSError, sqlite3.Error) as exc:
        raise HTTPException(status_code=503, detail='session activity unavailable') from exc


def _collect_activity(root, homes):
    now = time.time()
    inventories = {name: _activity_rows(root, home) for name, home in homes}
    identity_owners = defaultdict(list)
    global_sessions = defaultdict(list)
    for name, inventory in inventories.items():
        if inventory:
            identity_owners[inventory[0]].append(name)
            for sid in inventory[1]:
                global_sessions[sid].append(name)
    results = {}
    for name, inventory in inventories.items():
        reasons = {'bounded_observation', 'host_identity_not_in_lease', 'persistence_disabled_turns_not_observed'}
        results[name] = {'version': 1, 'coverage': 'observed' if inventory else 'unavailable',
                         'observed_active_count': 0 if inventory else None,
                         'observed_child_active': False if inventory else None,
                         'observed_child_count': 0 if inventory else None,
                         'observed_at': now, 'unknown_reasons': [], 'definition': 'native active-turn lease'}
        if not inventory:
            reasons.add('database_or_schema_unavailable')
        elif len(identity_owners[inventory[0]]) != 1:
            results[name].update(coverage='unavailable', observed_active_count=None, observed_child_active=None, observed_child_count=None)
            reasons.add('database_owner_ambiguous')
        results[name]['unknown_reasons'] = sorted(reasons)
    roots = defaultdict(set)
    children = defaultdict(set)
    for name, inventory in inventories.items():
        if not inventory or results[name]['coverage'] != 'observed':
            continue
        _, sessions, leases = inventory
        for sid, holder, acquired, expires in leases:
            reason = _evidence.lease_reason(holder, acquired, expires, now)
            row = sessions.get(sid)
            if reason:
                results[name]['unknown_reasons'].append(reason)
            elif not row:
                results[name]['unknown_reasons'].append('session_row_missing')
            elif row[1] == 'subagent':
                parent = row[2]
                owners = global_sessions.get(parent, []) if parent else []
                if any(v is None for v in inventories.values()) or len(owners) != 1 or results[owners[0]]['coverage'] != 'observed':
                    results[name]['unknown_reasons'].append('child_owner_unknown')
                elif inventories[owners[0]][1][parent][1] == 'subagent':
                    results[name]['unknown_reasons'].append('child_parent_not_foreground')
                else:
                    results[owners[0]]['observed_child_active'] = True
                    children[owners[0]].add(sid)
            else:
                lineage = _lineage_root(sid, sessions)
                if lineage is None:
                    results[name]['unknown_reasons'].append('lineage_unknown')
                else:
                    roots[name].add(lineage)
    for name, result in results.items():
        if result['coverage'] == 'observed':
            result['observed_active_count'] = len(roots[name])
            result['observed_child_count'] = len(children[name])
            if any(v is None for v in inventories.values()):
                result['unknown_reasons'].append('other_profile_inventory_unavailable')
        result['unknown_reasons'] = sorted(set(result['unknown_reasons']))
    return results, children


def _collect_child_metadata(root, homes, leased):
    """Bounded native identity observations; recency is not execution evidence."""
    now = time.time()
    inventories = {}
    identities = defaultdict(list)
    for name, home in homes:
        try:
            db = (home / 'state.db').resolve(strict=True)
            if not db.is_relative_to(root.resolve()):
                raise OSError('database outside root')
            stat = db.stat()
            identity = (stat.st_dev, stat.st_ino)
            con = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True, timeout=1)
            try:
                con.execute('PRAGMA query_only=ON')
                con.execute('BEGIN')
                parents = con.execute('SELECT id,source FROM sessions LIMIT ?', (_ACTIVITY_LIMIT + 1,)).fetchall()
                if len(parents) > _ACTIVITY_LIMIT:
                    raise ValueError('session inventory exceeds limit')
                worker = con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='worker_executions'").fetchone()
                worker_sql = "(SELECT CASE WHEN count(*)=1 THEN max(w.status) END FROM worker_executions w WHERE w.session_id=s.id AND w.kind='child')" if worker else 'NULL'
                rows = con.execute("SELECT s.id,s.parent_session_id,s.started_at,s.ended_at,s.end_reason,s.last_activity_at," + worker_sql + " FROM sessions s WHERE s.source='subagent' AND s.parent_session_id IS NOT NULL ORDER BY max(coalesce(s.ended_at,0),coalesce(s.started_at,0),coalesce(s.last_activity_at,0)) DESC, s.id LIMIT 51").fetchall()
            finally:
                con.close()
            inventories[name] = (identity, dict(parents), rows)
            identities[identity].append(name)
        except (OSError, sqlite3.Error, ValueError):
            inventories[name] = None
    owners = defaultdict(list)
    for name, inv in inventories.items():
        if inv:
            for sid, source in inv[1].items():
                owners[sid].append((name, source))
    result = {name: {'availability': 'available' if inv and len(identities[inv[0]]) == 1 else 'unknown', 'children': [], 'truncated': bool(inv and len(inv[2]) > 50)} for name, inv in inventories.items()}
    for name, inv in inventories.items():
        if not inv or result[name]['availability'] != 'available':
            continue
        for sid, parent, started, ended, reason, last, worker in inv[2][:50]:
            matches = owners.get(parent, [])
            if len(matches) != 1 or matches[0][1] == 'subagent' or result[matches[0][0]]['availability'] != 'available':
                result[name]['availability'] = 'unknown'
                for owner, _ in matches:
                    result[owner]['availability'] = 'unknown'
                continue
            owner = matches[0][0]
            if owner != name and any(v is None for v in inventories.values()):
                result[owner]['availability'] = 'unknown'
                continue
            last_seen = max(v for v in (started, last, 0) if isinstance(v, (int, float)) and math.isfinite(v))
            if ended is not None or worker == 'terminal' or reason in ('completed', 'failed', 'interrupted'):
                kind = reason if reason in ('completed', 'failed', 'interrupted') else 'ended'
                terminal_at = ended if isinstance(ended, (int, float)) and math.isfinite(ended) else last_seen
                if terminal_at < now - 30:
                    continue
            elif last_seen < now - 1200:
                kind = 'stale'
            elif worker == 'registered':
                kind = 'queued'
            else:
                kind = 'recent'
            result[owner]['children'].append({'id': sid, 'kind': kind, 'leased': sid in leased[owner]})
    for name, item in result.items():
        # Shared IDs avoid counting a lease and metadata row twice. Only rows
        # positively classified as queued/recent are eligible; a lease whose
        # metadata was omitted by the bound must not resurrect an ended row.
        if len(item['children']) > 50:
            item['children'] = item['children'][:50]
            item['truncated'] = True
        eligible = {row['id'] for row in item['children'] if row['kind'] in ('queued', 'recent')}
        item['presentation_count'] = len(eligible)
    return result


def collect_snapshot(root: Path, limit: int = MAX_ROWS):
    if not isinstance(limit, int) or isinstance(limit, bool) or not 1 <= limit <= MAX_ROWS:
        raise ValueError('invalid limit')
    root = Path(root)
    homes = list(islice(_profile_homes(root), MAX_PROFILES + 1))
    if len(homes) > MAX_PROFILES:
        raise ValueError('profile inventory exceeds snapshot limit')
    activity, leased = _collect_activity(root, homes)
    metadata = _collect_child_metadata(root, homes, leased)
    profiles = [_read_profile(root, name, home, limit) for name, home in homes]
    for p in profiles:
        p['activity'] = activity[p['profile']]
        p['activity']['child_metadata'] = metadata[p['profile']]
    return {'version': 2, 'source_root': 'default', 'source_id': _identity(str(root.resolve())),
            'server_epoch': SERVER_EPOCH, 'profiles': profiles}


@lru_cache(maxsize=1)
def _status_collector():
    spec = importlib.util.spec_from_file_location('sessioncrew_status', Path(__file__).resolve().parent / 'status.py')
    collector = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(collector)
    return collector


@router.get('/status')
def status():
    root = get_default_hermes_root()
    try:
        home = get_hermes_home().resolve()
        homes = dict(_profile_homes(root))
        if home not in {path.resolve() for path in homes.values()}:
            raise HTTPException(status_code=403, detail='SessionCrew runtime outside profile inventory')
        collector = _status_collector()
        rows = collector.collect_status()
        for row in rows:
            owner_home = homes.get(row['profile'])
            # An incomplete foreground scan cannot veto a separately verified oneshot.
            if owner_home is not None and row.get('active_turn') is not False and (row['online'] or row.get('waiting')):
                proof = _oneshot_activity(root, owner_home)
                if proof is not None:
                    row['active_turn'] = True
                    row['oneshot_activity'] = proof
            collector.project_execution_status(row)
        return rows
    except OSError as exc:
        raise HTTPException(status_code=503, detail='profile inventory unavailable') from exc


@router.get('/completion-snapshot')
def snapshot():
    root = get_default_hermes_root()
    # Native plugin routing enforces the requesting profile's explicit consent.
    # Independently restrict the runtime home to this root's real inventory.
    try:
        home = get_hermes_home().resolve()
        if home not in {path.resolve() for _, path in _profile_homes(root)}:
            raise HTTPException(status_code=403, detail='SessionCrew runtime outside profile inventory')
        return collect_snapshot(root)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except OSError as exc:
        raise HTTPException(status_code=503, detail='profile inventory unavailable') from exc
