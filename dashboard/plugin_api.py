"""SessionCrew's profile-authorized status, completion and folder API."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import stat
import re
import sys
import time
import unicodedata
import uuid
from collections import defaultdict
from itertools import islice
from typing import Annotated
try:
    import fcntl
except ImportError:
    fcntl = None

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr, field_validator, model_validator
from hermes_constants import get_default_hermes_root, get_hermes_home, named_profile_is_live

_spec = importlib.util.spec_from_file_location('sessioncrew_status', Path(__file__).with_name('status.py'))
assert _spec is not None and _spec.loader is not None
_status = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_status)
_spec = importlib.util.spec_from_file_location('sessioncrew_session_marks', Path(__file__).with_name('session_marks.py'))
assert _spec is not None and _spec.loader is not None
_marks = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_marks)
_spec = importlib.util.spec_from_file_location('sessioncrew_unread_completions', Path(__file__).with_name('unread_completions.py'))
assert _spec is not None and _spec.loader is not None
_unread = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_unread)
_spec = importlib.util.spec_from_file_location('sessioncrew_push', Path(__file__).with_name('push.py'))
assert _spec is not None and _spec.loader is not None
_push_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_push_module)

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


LabelId = Annotated[StrictStr, Field(pattern=r'^[a-z0-9][a-z0-9_-]{0,63}$')]


class _MarksBody(BaseModel):
    model_config = ConfigDict(extra='forbid')

    @model_validator(mode='before')
    @classmethod
    def _encodable(cls, body):
        # FastAPI echoes a refused body in its 422, and a lone surrogate or NaN there turns the reply into a 500.
        try:
            json.dumps(body, ensure_ascii=False, allow_nan=False, default=str).encode()
        except ValueError:
            raise HTTPException(status_code=422, detail='invalid body') from None
        return body


class SessionMarkRequest(_MarksBody):
    session_id: StrictStr = Field(min_length=1, max_length=256)
    label: LabelId | None = None
    unread: StrictBool = False

    @model_validator(mode='after')
    def _complete(self):
        if not _status.journal.good_id(self.session_id):
            raise ValueError('invalid session_id')
        if not self.changes():
            raise ValueError('label or unread is required')
        return self

    def changes(self):
        """Only the fields the client sent: an absent label keeps its value, a null one clears it."""
        return self.model_dump(include={'label', 'unread'}, exclude_unset=True)


class LabelFields(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: StrictStr | None = Field(default=None, min_length=1, max_length=16)
    color: _marks.Color = 'gray'
    auto: StrictBool = False

    @field_validator('name')
    @classmethod
    def _clean(cls, name):
        if name is not None and (name != name.strip() or any(unicodedata.category(c) in ('Cc', 'Cs') for c in name)):
            raise ValueError('invalid name')
        return name


class SessionLabelRequest(_MarksBody):
    id: LabelId
    label: LabelFields | None

    @model_validator(mode='after')
    def _complete(self):
        changes = self.changes()
        if changes == {}:
            raise ValueError('name, color or auto is required')
        if changes and changes.get('name', '') is None and self.id not in _marks.BUILT_IN:
            raise ValueError('name is required')
        return self

    def changes(self):
        """Only the fields the client sent, or ``None`` to remove the label."""
        return self.label and self.label.model_dump(exclude_unset=True)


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
            if home not in {path.resolve() for _, path in _folder_profile_homes(root)}:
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


def _folder_profile_homes(root):
    """Preserve the established folder runtime scope, including new homes."""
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


def _profile_homes(root: Path):
    root = root.resolve(strict=True)
    yield 'default', root
    profiles = root / 'profiles'
    if profiles.is_symlink():
        raise OSError('symlinked profile inventory')
    try:
        entries = sorted(profiles.iterdir(), key=lambda p: p.name)
    except FileNotFoundError:
        return
    for entry in entries:
        if (entry.name != 'default' and _PROFILE.fullmatch(entry.name) and not entry.is_symlink()
                and named_profile_is_live(entry)):
            yield entry.name, entry


def _inventory(root):
    homes = list(islice(_profile_homes(root), MAX_PROFILES + 1))
    if len(homes) > MAX_PROFILES:
        raise HTTPException(status_code=503, detail='profile inventory exceeds limit')
    root = homes[0][1]
    info = root.stat()
    return _identity(f'{root}:{info.st_dev}:{info.st_ino}'), homes


def _authorized_inventory():
    root = get_default_hermes_root()
    source_id, homes = _inventory(root)
    raw = get_hermes_home()
    home = raw.resolve()
    if home not in {path for _, path in homes} or (raw.is_symlink() and home != root.resolve()):
        raise HTTPException(status_code=403, detail='SessionCrew runtime outside profile inventory')
    return source_id, homes


def _row_owner_homes(root: Path):
    """Do not claim unique ownership when an inventory member could not be searched."""
    root = root.resolve(strict=True)
    yield 'default', root
    profiles = root / 'profiles'
    if profiles.is_symlink():
        raise OSError('symlinked profile inventory')
    try:
        entries = sorted(profiles.iterdir(), key=lambda p: p.name)
    except FileNotFoundError:
        return
    for entry in entries:
        if entry.name == '.DS_Store' and not entry.is_symlink() and entry.is_file():
            continue
        if (entry.name == 'default' or not _PROFILE.fullmatch(entry.name)
                or entry.is_symlink() or not named_profile_is_live(entry)):
            raise OSError('unsupported profile inventory entry')
        yield entry.name, entry


def _find_rows(root: Path, ids: list[str]):
    """Every ``(profile, home, source)`` holding each id; raises unless every profile was searched."""
    homes = list(islice(_row_owner_homes(root), MAX_PROFILES + 1))
    if len(homes) > MAX_PROFILES:
        raise OSError('profile inventory exceeds limit')
    found = defaultdict(list)
    for name, home in homes:
        with _status.reader(home) as (store, _):
            for sid in set(ids):
                row = _stored_row(store, sid)
                if row is not None:
                    found[sid].append((name, home, row.source))
    return found


def _stored_row(store, sid):
    row = store.sessions.list_row(sid)
    if row is not None and row.session_id != sid:
        raise ValueError('session row mismatch')
    return row


def _row_owner_details(root: Path, ids: list[str]):
    if not all(map(_status.journal.good_id, ids)) or not ids:
        return {}, {}
    try:
        unique = {sid: values[0] for sid, values in _find_rows(root, ids).items() if len(values) == 1}
        return ({sid: name for sid, (name, _, _) in unique.items()},
                {sid: source for sid, (_, _, source) in unique.items() if _status.journal.good_id(source)})
    except Exception:
        return {}, {}


def row_owners(root: Path, ids: list[str]):
    return _row_owner_details(root, ids)[0]


@router.post('/row-owners')
def row_owners_endpoint(request: RowOwnerRequest):
    try:
        _authorized_inventory()
        owners, sources = _row_owner_details(get_default_hermes_root(), request.ids)
        return {'owners': owners, 'sources': sources}
    except OSError as exc:
        raise HTTPException(status_code=503, detail='profile inventory unavailable') from exc


def _mark_row(name, sid, mark, chain=(), source=None):
    return {'profile': name, 'session_id': sid, 'ids': list(chain) or [sid],
            'source': source if chain and _status.journal.good_id(source) else None,
            'label': mark['label'], 'unread': mark['unread'], 'updated_at_ms': mark['updated_at_ms']}


def _mark_rows(name, home, marks):
    """Marks of one profile, without deleted sessions; all of them, unresolved, when its store is unreadable."""
    try:
        rows = []
        with _status.reader(home) as (store, _):
            for mark in marks:
                sid = mark['session_id']
                stored = _stored_row(store, sid)
                if stored is not None:
                    rows.append(_mark_row(name, sid, mark, _status.read_chain(store, sid), stored.source))
        return rows
    except Exception:
        return [_mark_row(name, mark['session_id'], mark) for mark in marks]


@router.get('/session-marks')
def session_marks():
    try:
        source_id, homes = _authorized_inventory()
        labels, stored = _marks.read(homes[0][1])
        marks = defaultdict(list)
        for mark in stored:
            marks[mark['profile']].append(mark)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail='session marks unavailable') from exc
    return {'version': 1, 'source_id': source_id, 'server_epoch': SERVER_EPOCH, 'labels': labels,
            'marks': [row for name, home in homes if name in marks for row in _mark_rows(name, home, marks[name])]}


@router.post('/session-marks')
def set_session_mark(request: SessionMarkRequest):
    sid = request.session_id
    try:
        source_id, homes = _authorized_inventory()
        owners = _find_rows(homes[0][1], [sid])[sid]
        if not owners:
            raise HTTPException(status_code=404, detail='session not found')
        if len(owners) > 1:
            raise HTTPException(status_code=409, detail='session id exists in several profiles')
        name, home, source = owners[0]
        with _marks.edit(homes[0][1]) as db:
            with _status.reader(home) as (store, _):
                chain = _status.read_chain(store, sid)
                if not chain:
                    raise ValueError('session lineage unavailable')
                deleted = [old for old in _marks.marked(db, name) if _stored_row(store, old) is None]
            _marks.forget(db, name, deleted)
            mark = _marks.apply(db, name, chain[0], request.changes(), time.time_ns() // 1_000_000)
            labels = _marks.labels(db)
    except HTTPException:
        raise
    except _marks.Conflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=503, detail='session marks unavailable') from exc
    return {'version': 1, 'source_id': source_id, 'server_epoch': SERVER_EPOCH, 'labels': labels,
            'mark': mark and _mark_row(name, chain[0], mark, chain, source)}


@router.post('/session-labels')
def set_session_label(request: SessionLabelRequest):
    try:
        source_id, homes = _authorized_inventory()
        with _marks.edit(homes[0][1]) as db:
            _marks.change_label(db, request.id, request.changes(), time.time_ns() // 1_000_000)
            labels = _marks.labels(db)
    except HTTPException:
        raise
    except _marks.Incomplete as exc:
        raise HTTPException(status_code=422, detail='a new label needs a name and a color') from exc
    except _marks.Conflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=503, detail='session labels unavailable') from exc
    return {'version': 1, 'source_id': source_id, 'server_epoch': SERVER_EPOCH, 'labels': labels}


def _status_rows(source_id, homes):
    now = time.time_ns() // 1_000_000
    return [_status.status_row(name, home, source_id, SERVER_EPOCH, now) for name, home in homes]


def _completion_snapshot(source_id, homes, limit):
    now = time.time_ns() // 1_000_000
    return {'version': 3, 'source_id': source_id, 'server_epoch': SERVER_EPOCH,
            'profiles': [_status.completion_row(name, home, now, limit) for name, home in homes]}


def collect_snapshot(root: Path, limit: int = MAX_ROWS):
    if type(limit) is not int or not 1 <= limit <= MAX_ROWS:
        raise ValueError('invalid limit')
    return _completion_snapshot(*_inventory(root), limit)


@router.get('/status')
def status():
    try:
        return _status_rows(*_authorized_inventory())
    except OSError as exc:
        raise HTTPException(status_code=503, detail='profile inventory unavailable') from exc


class CompletionReadKey(BaseModel):
    model_config = ConfigDict(extra='forbid')
    seq: int = Field(strict=True, ge=1, le=_unread.MAX_SEQ)
    hash: StrictStr = Field(min_length=1, max_length=256)

    @field_validator('hash')
    @classmethod
    def wire_id(cls, value):
        if not _unread.wire_id(value):
            raise ValueError('invalid completion hash')
        return value


class CompletionReadRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    profile: StrictStr = Field(pattern=_PROFILE.pattern)
    dataset: StrictStr = Field(min_length=1, max_length=256)
    gap: int = Field(strict=True, ge=0, le=_unread.MAX_SEQ)
    events: list[CompletionReadKey] = Field(min_length=1, max_length=_unread.MAX_EVENTS)

    @field_validator('dataset')
    @classmethod
    def wire_id(cls, value):
        if not _unread.wire_id(value):
            raise ValueError('invalid completion dataset')
        return value


def _notify_completion_read():
    # Under hermes serve this shares the hook's in-process status coalescer.
    # Hosted plugin APIs have no global-event forwarder; polling is the fallback.
    _push_module._push('status')


@router.post('/completion-read')
def completion_read(request: CompletionReadRequest):
    try:
        source_id, homes = _authorized_inventory()
        home = dict(homes).get(request.profile)
        if home is None:
            raise HTTPException(status_code=404, detail='profile not found')
        keys = {(event.seq, event.hash) for event in request.events}
        if sum(len(turn) + 32 for _, turn in keys) > _unread.MAX_CHARS:
            raise HTTPException(status_code=422, detail='completion read exceeds limit')
        with _unread.edit(_status.journal, homes[0][1], create=False) as db:
            now = time.time_ns() // 1_000_000
            sample = _status.completion_row(request.profile, home, now, MAX_ROWS)
            result = _unread.acknowledge(db, request.profile, request.dataset, request.gap, keys, now, sample)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail='completion ledger unavailable') from exc
    if result['removed']:
        _notify_completion_read()
    return {'version': 1, 'source_id': source_id, 'server_epoch': SERVER_EPOCH, **result}


@router.get('/completion-snapshot')
def snapshot():
    try:
        source_id, homes = _authorized_inventory()
    except OSError as exc:
        raise HTTPException(status_code=503, detail='profile inventory unavailable') from exc
    data = None
    try:
        # Sample inside the same writer transaction as POST. In particular an
        # older dataset snapshot must not overwrite a newer dataset's ledger.
        with _unread.edit(_status.journal, homes[0][1]) as db:
            data = _completion_snapshot(source_id, homes, MAX_ROWS)
            ledger = _unread.reconcile(db, data['profiles'], time.time_ns() // 1_000_000)
    except Exception:
        if data is None:
            data = _completion_snapshot(source_id, homes, MAX_ROWS)
        ledger = {'status': 'unavailable'}
    return {**data, 'unread_ledger': {'version': 1, **ledger}}
