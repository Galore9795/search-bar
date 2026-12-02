"""Talk to XWayland for input geometry, native 240Hz drag, and GNOME live blur."""
import ctypes
import ctypes.util
import hashlib
import json
import subprocess
import sys
import time

from gi.repository import Gio, GLib


class Rectangle(ctypes.Structure):
    _fields_ = [
        ('x', ctypes.c_short), ('y', ctypes.c_short),
        ('width', ctypes.c_ushort), ('height', ctypes.c_ushort),
    ]


class XClientMessageData(ctypes.Union):
    _fields_ = [('b', ctypes.c_char * 20), ('s', ctypes.c_short * 10), ('l', ctypes.c_long * 5)]


class XClientMessageEvent(ctypes.Structure):
    _fields_ = [
        ('type', ctypes.c_int), ('serial', ctypes.c_ulong), ('send_event', ctypes.c_int),
        ('display', ctypes.c_void_p), ('window', ctypes.c_ulong), ('message_type', ctypes.c_ulong),
        ('format', ctypes.c_int), ('data', XClientMessageData),
    ]


class XEvent(ctypes.Union):
    _fields_ = [('type', ctypes.c_int), ('xclient', XClientMessageEvent), ('pad', ctypes.c_long * 24)]


xlib = ctypes.CDLL(ctypes.util.find_library('X11'))
xext = ctypes.CDLL(ctypes.util.find_library('Xext'))
xlib.XOpenDisplay.argtypes = [ctypes.c_char_p]
xlib.XOpenDisplay.restype = ctypes.c_void_p
xlib.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
xlib.XDefaultRootWindow.restype = ctypes.c_ulong
xlib.XInternAtom.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
xlib.XInternAtom.restype = ctypes.c_ulong
xlib.XSendEvent.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_long, ctypes.POINTER(XEvent)]
xlib.XSendEvent.restype = ctypes.c_int
xlib.XFlush.argtypes = [ctypes.c_void_p]
xlib.XCloseDisplay.argtypes = [ctypes.c_void_p]
xlib.XMoveWindow.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_int]
xlib.XMoveWindow.restype = ctypes.c_int
xlib.XTranslateCoordinates.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_int, ctypes.c_int,
    ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_ulong),
]
xlib.XTranslateCoordinates.restype = ctypes.c_int
xlib.XQueryPointer.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong,
    ctypes.POINTER(ctypes.c_ulong), ctypes.POINTER(ctypes.c_ulong),
    ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int),
    ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int),
    ctypes.POINTER(ctypes.c_uint),
]
xlib.XQueryPointer.restype = ctypes.c_int
xext.XShapeCombineRectangles.argtypes = [
    ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_int, ctypes.c_int,
    ctypes.POINTER(Rectangle), ctypes.c_int, ctypes.c_int, ctypes.c_int,
]

display = xlib.XOpenDisplay(None)
bus = None
last_backdrop_digest = None
last_backdrop_box = None


def capture_behind(x, y, width, height, exclude='prism', sample_scale=1.0, reset=False):
    global bus, last_backdrop_digest, last_backdrop_box
    box = (int(x), int(y), int(width), int(height), float(sample_scale))
    if reset or box != last_backdrop_box:
        last_backdrop_digest = None
        last_backdrop_box = box
    try:
        if not bus:
            bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        reply = bus.call_sync(
            'org.gnome.Shell', '/local/linreburn/MenuBackdrop', 'local.linreburn.MenuBackdrop',
            'CaptureBehind',
            GLib.Variant('(iiiisd)', (int(x), int(y), int(width), int(height), str(exclude), float(sample_scale))),
            GLib.VariantType.new('(s)'),
            Gio.DBusCallFlags.NO_AUTO_START, 180, None,
        )
        encoded = reply.unpack()[0]
        if not encoded:
            return {'supported': True, 'changed': False}
        digest = hashlib.blake2b(encoded.encode('ascii'), digest_size=8).hexdigest()
        if digest == last_backdrop_digest:
            return {'supported': True, 'changed': False}
        last_backdrop_digest = digest
        return {'supported': True, 'changed': True, 'data': encoded}
    except GLib.Error as err:
        msg = str(err)
        if 'UnknownMethod' in msg or 'UnknownObject' in msg or 'ServiceUnknown' in msg:
            return {'supported': False, 'changed': False}
        return {'supported': True, 'changed': False}
    except ValueError:
        return {'supported': True, 'changed': False}


def set_live_blur(target, spec):
    global bus
    try:
        if not bus:
            bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        reply = bus.call_sync(
            'org.gnome.Shell', '/local/linreburn/MenuBackdrop', 'local.linreburn.MenuBackdrop',
            'SetLiveBlurV2',
            GLib.Variant('(ss)', (str(target), json.dumps(spec))),
            GLib.VariantType.new('(b)'),
            Gio.DBusCallFlags.NO_AUTO_START, 150, None,
        )
        return {'supported': True, 'active': bool(reply.unpack()[0]) and spec.get('visible') is True}
    except GLib.Error as err:
        unavailable = any(err.matches(Gio.dbus_error_quark(), code) for code in (
            Gio.DBusError.UNKNOWN_METHOD, Gio.DBusError.UNKNOWN_OBJECT,
            Gio.DBusError.SERVICE_UNKNOWN, Gio.DBusError.NAME_HAS_NO_OWNER,
        ))
        return {'supported': not unavailable, 'active': False}


def click_region(window, values):
    if not display:
        return
    rects = (Rectangle * len(values))(
        *(Rectangle(r['x'], r['y'], r['width'], r['height']) for r in values)
    )
    shape_input = 2
    shape_set = 0
    unsorted = 0
    xext.XShapeCombineRectangles(display, window, shape_input, 0, 0, rects, len(rects), shape_set, unsorted)
    xlib.XFlush(display)


def drag_window(window, min_x, max_x, min_y, max_y):
    """High-frequency (240Hz) direct X11 XMoveWindow drag loop for toolbar windows (zero IPC lag, zero WM shadow)."""
    if not display:
        return None
    root = xlib.XDefaultRootWindow(display)
    win = int(window)
    root_ret = ctypes.c_ulong()
    child_ret = ctypes.c_ulong()
    rx0 = ctypes.c_int()
    ry0 = ctypes.c_int()
    wx_tmp = ctypes.c_int()
    wy_tmp = ctypes.c_int()
    mask = ctypes.c_uint()
    if not xlib.XQueryPointer(
        display, root,
        ctypes.byref(root_ret), ctypes.byref(child_ret),
        ctypes.byref(rx0), ctypes.byref(ry0),
        ctypes.byref(wx_tmp), ctypes.byref(wy_tmp),
        ctypes.byref(mask),
    ):
        return None
    # Button1Mask = 1 << 8 = 256
    if not (mask.value & 256):
        return None
    orig_x = ctypes.c_int()
    orig_y = ctypes.c_int()
    child_dummy = ctypes.c_ulong()
    if not xlib.XTranslateCoordinates(display, win, root, 0, 0, ctypes.byref(orig_x), ctypes.byref(orig_y), ctypes.byref(child_dummy)):
        return None

    start_rx, start_ry = rx0.value, ry0.value
    base_x, base_y = orig_x.value, orig_y.value
    last_x, last_y = base_x, base_y
    rx = ctypes.c_int()
    ry = ctypes.c_int()
    deadline = time.monotonic() + 30.0

    while time.monotonic() < deadline:
        if not xlib.XQueryPointer(
            display, root,
            ctypes.byref(root_ret), ctypes.byref(child_ret),
            ctypes.byref(rx), ctypes.byref(ry),
            ctypes.byref(wx_tmp), ctypes.byref(wy_tmp),
            ctypes.byref(mask),
        ):
            break
        if not (mask.value & 256):
            break
        nx = base_x + (rx.value - start_rx)
        ny = base_y + (ry.value - start_ry)
        if min_x is not None and max_x is not None:
            nx = max(min_x, min(max_x, nx))
        if min_y is not None and max_y is not None:
            ny = max(min_y, min(max_y, ny))
        if nx != last_x or ny != last_y:
            last_x, last_y = nx, ny
            xlib.XMoveWindow(display, win, nx, ny)
            xlib.XFlush(display)
        time.sleep(0.004)  # ~240Hz polling directly on local X11 socket

    return {'x': last_x, 'y': last_y}


def pin_all_workspaces(window):
    if not display:
        return
    event = XEvent()
    event.xclient.type = 33
    event.xclient.send_event = 1
    event.xclient.display = display
    event.xclient.window = int(window)
    event.xclient.message_type = xlib.XInternAtom(display, b'_NET_WM_DESKTOP', 0)
    event.xclient.format = 32
    event.xclient.data.l[0] = 0xFFFFFFFF
    event.xclient.data.l[1] = 2
    root = xlib.XDefaultRootWindow(display)
    mask = (1 << 19) | (1 << 20)
    xlib.XSendEvent(display, root, 0, mask, ctypes.byref(event))
    xlib.XFlush(display)


def desktop_state():
    global bus
    try:
        if not bus:
            bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        reply = bus.call_sync(
            'org.gnome.Shell', '/local/linreburn/CrossPet', 'local.linreburn.CrossPet',
            'GetState', None, GLib.VariantType.new('(s)'), Gio.DBusCallFlags.NO_AUTO_START, 150, None,
        )
        state = json.loads(reply.unpack()[0])
        focus = state.get('focus') or {}
        workspace = int(state.get('active-workspace', -1))
        focus_ws = int(focus.get('workspace', -1))
        fullscreen_here = bool(focus.get('fullscreen')) and (
            workspace < 0 or focus_ws < 0 or focus_ws == workspace or bool(focus.get('sticky'))
        )
        return {'fullscreen': fullscreen_here, 'workspace': workspace}
    except (GLib.Error, ValueError):
        try:
            root = subprocess.check_output(['xprop', '-root', '_NET_ACTIVE_WINDOW', '_NET_CURRENT_DESKTOP'], text=True, timeout=.2)
            active = next((line.split()[-1] for line in root.splitlines() if '_NET_ACTIVE_WINDOW' in line), '0x0')
            ws_line = next((line.split()[-1] for line in root.splitlines() if '_NET_CURRENT_DESKTOP' in line), '-1')
            workspace = int(ws_line) if ws_line.isdigit() else -1
            if active == '0x0':
                return {'fullscreen': False, 'workspace': workspace}
            state = subprocess.check_output(['xprop', '-id', active, '_NET_WM_STATE'], text=True, timeout=.2)
            return {'fullscreen': '_NET_WM_STATE_FULLSCREEN' in state, 'workspace': workspace}
        except (OSError, subprocess.SubprocessError, IndexError, ValueError):
            return {'fullscreen': False, 'workspace': -1}


try:
    for line in sys.stdin:
        item = json.loads(line)
        if item['action'] == 'shape':
            click_region(item['window'], item['rects'])
        elif item['action'] == 'sticky':
            pin_all_workspaces(item['window'])
        elif item['action'] == 'start_move':
            pos = drag_window(
                item['window'],
                item.get('minX'), item.get('maxX'),
                item.get('minY'), item.get('maxY'),
            )
            if pos is not None:
                print(json.dumps({'type': 'drag_done', **pos}), flush=True)
        elif item['action'] == 'fullscreen':
            print(json.dumps({'type': 'fullscreen', 'id': item['id'], **desktop_state()}), flush=True)
        elif item['action'] == 'backdrop_behind':
            result = capture_behind(
                item['x'], item['y'], item['width'], item['height'],
                item.get('exclude', 'prism'), item.get('scale', 1.0), bool(item.get('reset', False)),
            )
            print(json.dumps({'type': 'backdrop', 'id': item['id'], **result}), flush=True)
        elif item['action'] == 'live_blur':
            result = set_live_blur(item.get('target', 'prism'), item.get('spec') or {'visible': False})
            print(json.dumps({'type': 'live_blur', 'id': item.get('id', 0), **result}), flush=True)
finally:
    if display:
        xlib.XCloseDisplay(display)
