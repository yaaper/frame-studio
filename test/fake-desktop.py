# A stand-in for a Linux desktop: it says whether it is light or dark, and what its theme is called.
# It speaks on the private bus of a test, and to the programs on a hidden screen, never to the real desktop.
# python3 fake-desktop.py <screen> [dark or light]   Each of these two words on its input is a change, and is announced like a real one:
# the wish first, and the name of the theme a moment later.
import ctypes
import struct
import sys
import threading
from gi.repository import Gio, GLib

SPACE, KEY = 'org.freedesktop.appearance', 'color-scheme'
FACE, PATH = 'org.freedesktop.portal.Settings', '/org/freedesktop/portal/desktop'
XML = f'''<node><interface name="{FACE}">
  <method name="Read"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
  <method name="ReadOne"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method>
  <signal name="SettingChanged"><arg type="s"/><arg type="s"/><arg type="v"/></signal>
</interface></node>'''
number = {'dark': 1, 'light': 2}
now = [sys.argv[2] if len(sys.argv) > 2 else 'light']

# The settings that programs read from the screen itself.
X = ctypes.CDLL('libX11.so.6')
X.XOpenDisplay.restype = ctypes.c_void_p
X.XDefaultRootWindow.restype = X.XCreateSimpleWindow.restype = X.XInternAtom.restype = ctypes.c_ulong
X.XInternAtom.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
X.XDefaultRootWindow.argtypes = X.XFlush.argtypes = [ctypes.c_void_p]
X.XCreateSimpleWindow.argtypes = [ctypes.c_void_p, ctypes.c_ulong] + [ctypes.c_int] * 2 + [ctypes.c_uint] * 3 + [ctypes.c_ulong] * 2
X.XSetSelectionOwner.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong]
X.XChangeProperty.argtypes = [ctypes.c_void_p] + [ctypes.c_ulong] * 3 + [ctypes.c_int] * 2 + [ctypes.c_char_p, ctypes.c_int]
screen = X.XOpenDisplay(sys.argv[1].encode())
window = X.XCreateSimpleWindow(screen, X.XDefaultRootWindow(screen), 0, 0, 1, 1, 0, 0, 0)
settings = X.XInternAtom(screen, b'_XSETTINGS_SETTINGS', 0)
serial = [0]


def name(theme):
    serial[0] += 1
    key, value = b'Net/ThemeName', theme.encode()
    pad = lambda b: b + b'\0' * (-len(b) % 4)
    data = struct.pack('<B3xII', 0, serial[0], 1) + struct.pack('<BxH', 1, len(key)) + pad(key) + struct.pack('<II', serial[0], len(value)) + pad(value)
    X.XChangeProperty(screen, window, settings, settings, 8, 0, data, len(data))
    X.XFlush(screen)


def named():
    name('Adwaita-dark' if now[0] == 'dark' else 'Adwaita')


def answer(bus, sender, path, face, method, args, call):
    value = GLib.Variant('v', GLib.Variant('u', number[now[0]]))
    call.return_value(GLib.Variant.new_tuple(GLib.Variant('v', value) if method == 'Read' else value))


def change(word):
    now[0] = word
    bus.emit_signal(None, PATH, FACE, 'SettingChanged', GLib.Variant('(ssv)', (SPACE, KEY, GLib.Variant('u', number[word]))))
    GLib.timeout_add(120, named)


def listen():
    for line in sys.stdin:
        GLib.idle_add(change, line.strip())
    GLib.idle_add(loop.quit)


named()
X.XSetSelectionOwner(screen, X.XInternAtom(screen, b'_XSETTINGS_S0', 0), window, 0)
X.XFlush(screen)
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
loop = GLib.MainLoop()
bus.register_object(PATH, Gio.DBusNodeInfo.new_for_xml(XML).interfaces[0], answer, None, None)
Gio.bus_own_name_on_connection(bus, 'org.freedesktop.portal.Desktop', Gio.BusNameOwnerFlags.NONE, lambda *_: print('ready', flush=True), None)
threading.Thread(target=listen, daemon=True).start()
loop.run()
