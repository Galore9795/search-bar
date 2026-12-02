import base64
import json
import os
from pathlib import Path
import subprocess
import sys

from gi.repository import Gio, GLib


PROJECT = Path(__file__).resolve().parents[1]
KEY = '<Alt>space'
CUSTOM_PATH = '/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/prism_alt_space/'
WINDOW_KEY = 'activate-window-menu'
CUSTOM_KEY = 'custom-keybindings'


def desktop_settings():
    return (
        Gio.Settings.new('org.gnome.desktop.wm.keybindings'),
        Gio.Settings.new('org.gnome.settings-daemon.plugins.media-keys'),
        Gio.Settings.new_with_path(
            'org.gnome.settings-daemon.plugins.media-keys.custom-keybinding', CUSTOM_PATH
        ),
    )


def quoted(argument, desktop=False):
    # Both launchers use GLib quoting. Desktop Entries also escape percent field codes.
    if desktop:
        argument = argument.replace('%', '%%').replace('\\', '\\\\')
    return '"' + argument.replace('\\', '\\\\').replace('"', '\\"').replace('$', '\\$').replace('`', '\\`') + '"'


def install():
    wm, media, shortcut = desktop_settings()
    paths = media.get_strv(CUSTOM_KEY)
    for path in paths:
        if path == CUSTOM_PATH:
            continue
        other = Gio.Settings.new_with_path(
            'org.gnome.settings-daemon.plugins.media-keys.custom-keybinding', path
        )
        if other.get_string('binding').lower() == KEY.lower():
            raise SystemExit(f'Alt+Space is already assigned to {other.get_string("name")}.')

    bindings = wm.get_strv(WINDOW_KEY)
    if not BACKUP.exists():
        BACKUP.parent.mkdir(parents=True, exist_ok=True)
        BACKUP.write_text(json.dumps([item for item in bindings if item.lower() == KEY.lower()]))

    DESKTOP_FILE.parent.mkdir(parents=True, exist_ok=True)
    DESKTOP_FILE.write_text(
        '[Desktop Entry]\nType=Application\nName=Prism\nComment=应用搜索与 AI\n'
        f'Exec={quoted(str(PROJECT / "scripts/launch"), desktop=True)}\n'
        f'Icon={PROJECT / "src/prism.png"}\nTerminal=false\nCategories=Utility;\nStartupNotify=false\n'
    )
    wm.set_strv(WINDOW_KEY, [item for item in bindings if item.lower() != KEY.lower()])
    shortcut.set_string('name', 'Prism Search')
    shortcut.set_string('command', f'{quoted(str(PROJECT / "scripts/launch"))} --toggle')
    shortcut.set_string('binding', KEY)
    if CUSTOM_PATH not in paths:
        media.set_strv(CUSTOM_KEY, [*paths, CUSTOM_PATH])
    Gio.Settings.sync()
    print('Prism is ready. Press Alt+Space.')


def remove():
    wm, media, shortcut = desktop_settings()
    media.set_strv(CUSTOM_KEY, [path for path in media.get_strv(CUSTOM_KEY) if path != CUSTOM_PATH])
    for key in ('name', 'command', 'binding'):
        shortcut.reset(key)
    if BACKUP.exists():
        current = wm.get_strv(WINDOW_KEY)
        restore = json.loads(BACKUP.read_text())
        wm.set_strv(WINDOW_KEY, list(dict.fromkeys([*current, *restore])))
        BACKUP.unlink()
    DESKTOP_FILE.unlink(missing_ok=True)
    Gio.Settings.sync()
    subprocess.run([PROJECT / 'scripts/launch', '--quit'], check=False, timeout=12)
    print('Prism shortcut removed.')


def list_apps():
    apps = []
    preferred = {
        'files': Gio.AppInfo.get_default_for_type('inode/directory', False),
        'browser': Gio.AppInfo.get_default_for_uri_scheme('https'),
    }
    for app in Gio.AppInfo.get_all():
        if not app.should_show() or not app.get_id():
            continue
        keywords = app.get_keywords() if isinstance(app, Gio.DesktopAppInfo) else None
        apps.append({
            'id': app.get_id(), 'name': app.get_display_name(),
            'generic': (app.get_generic_name() or '') if isinstance(app, Gio.DesktopAppInfo) else '',
            'description': app.get_description() or '', 'keywords': keywords or [],
        })
    print(json.dumps({
        'apps': sorted(apps, key=lambda app: app['name'].casefold()),
        'preferred': {key: app.get_id() for key, app in preferred.items() if app},
    }, ensure_ascii=False))


def launch(desktop_id):
    app = Gio.DesktopAppInfo.new(desktop_id)
    if app is None or not app.should_show() or not app.launch([], None):
        raise SystemExit('无法启动这个应用。')


def backdrop(bounds):
    try:
        connection = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        result = connection.call_sync(
            'org.gnome.Shell', '/local/linreburn/MenuBackdrop', 'local.linreburn.MenuBackdrop',
            'Capture', GLib.Variant('(iiii)', tuple(map(int, bounds))), GLib.VariantType.new('(s)'),
            Gio.DBusCallFlags.NO_AUTO_START, 160, None,
        )
        sys.stdout.buffer.write(base64.b64decode(result.unpack()[0], validate=True))
    except (GLib.Error, ValueError):
        return


if __name__ == '__main__':
    config_home = Path(os.environ.get('XDG_CONFIG_HOME', Path.home() / '.config'))
    data_home = Path(os.environ.get('XDG_DATA_HOME', Path.home() / '.local/share'))
    BACKUP = config_home / 'prism-alt-space' / 'window-menu-binding.json'
    DESKTOP_FILE = data_home / 'applications' / 'prism-alt-space.desktop'
    action = sys.argv[1]
    if action == 'apps':
        list_apps()
    elif action == 'launch':
        launch(sys.argv[2])
    elif action == 'install':
        install()
    elif action == 'remove':
        remove()
    elif action == 'backdrop':
        backdrop(sys.argv[2:6])
