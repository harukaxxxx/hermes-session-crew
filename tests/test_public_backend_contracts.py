"""SessionCrew uses public imports and bounded presentation metadata."""
import ast
import builtins
from test_status_reader import ROOT, fleet, load, rows


def test_backend_loads_without_private_helpers(monkeypatch):
    original = builtins.__import__

    def guarded(name, *args, **kwargs):
        if name in {'hermes_state_pidns', 'hermes_cli.profiles'}:
            raise ImportError('private helper unavailable')
        return original(name, *args, **kwargs)

    monkeypatch.setattr(builtins, '__import__', guarded)
    load('dashboard/plugin_api.py')


def test_native_sql_is_absent_from_router_and_projection():
    for file in ('plugin_api.py', 'status.py', 'waiting_status.py'):
        source = (ROOT / 'dashboard' / file).read_text()
        tree = ast.parse(source)
        names = {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)}
        names.update(alias.name for n in ast.walk(tree) if isinstance(n, ast.Import) for alias in n.names)
        assert 'sqlite3' not in names
        assert not (names & {'hermes_state', 'hermes_state_pidns', 'hermes_cli.profiles'})
        assert not any(n.startswith('persistence.sqlite') for n in names if n)


def test_profile_metadata_synthetic(monkeypatch, fleet):
    path = fleet.a / 'profile.yaml'
    def read(text):
        path.write_text(text, encoding='utf-8')
        return fleet.api._status.read_profile_meta(fleet.a)
    assert read('display_name: " Display  Name "\nui_meta:\n  hermes-bots:\n    title: " Bot  Title "\n') == {'display_name': 'Display  Name', 'bot_title': 'Bot  Title'}
    response = rows(fleet)['alpha']
    assert (response['display_name'], response['bot_title']) == ('Display  Name', 'Bot  Title')
    assert read('display_name: "  Name  "\nui_meta: []\n') == {'display_name': 'Name', 'bot_title': ''}
    assert read('display_name: [broken\n') == {}
    assert read('- not\n- mapping\n') == {}
    assert read('display_name: one\ndisplay_name: two\n') == {}
    monkeypatch.setattr(fleet.api._status.Path, 'open', lambda *a, **kw: (_ for _ in ()).throw(PermissionError()))
    assert fleet.api._status.read_profile_meta(fleet.a) == {}
