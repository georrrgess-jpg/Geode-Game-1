#!/usr/bin/env python3
"""Pictures of the built game in WebKitGTK, the engine nearest to an iPhone's Safari that runs on Linux.

    apt-get install -y webkit2gtk-driver xvfb
    npx vite build --outDir /tmp/build
    xvfb-run -a -s "-screen 0 900x1000x24" python3 tools/v9/safari.py /tmp/build /tmp/out [save.json] step...

A step is a data-testid to press; "=name" takes the picture name.png, "+2.5" waits that long, "!code" runs JavaScript.
Example:  shop-btn =hammers armory-tab-skins =skins drawer-close vault-btn =vault
save.json is the text of localStorage's geode_crack_v2. Without it the game starts new.
"""
import base64, http.server, json, os, shutil, subprocess, sys, threading, time, urllib.request

build, out, *steps = sys.argv[1:]
save = open(steps.pop(0)).read() if steps and steps[0].endswith('.json') else None
os.makedirs(out, exist_ok=True)


class Files(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=build, **k)

    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Files)
threading.Thread(target=server.serve_forever, daemon=True).start()
page = f'http://127.0.0.1:{server.server_address[1]}'
browser = shutil.which('MiniBrowser') or subprocess.getoutput('find /usr/lib* -name MiniBrowser -type f 2>/dev/null').split('\n')[0]
driver = subprocess.Popen(['WebKitWebDriver', '--port=4477'])
time.sleep(1.5)


def ask(method, path, body=None):
    data = json.dumps(body or {}).encode() if method == 'POST' else None
    req = urllib.request.Request('http://127.0.0.1:4477' + path, method=method, data=data, headers={'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=60))['value']


try:
    options = {'webkitgtk:browserOptions': {'binary': browser, 'args': ['--automation']}}
    at = '/session/' + ask('POST', '/session', {'capabilities': {'alwaysMatch': options}})['sessionId']

    def js(code, *args):
        return ask('POST', at + '/execute/sync', {'script': code, 'args': list(args)})

    ask('POST', at + '/window/rect', {'width': 430, 'height': 860})
    if save:  # any small file of the same address will do to put the save there first
        ask('POST', at + '/url', {'url': page + '/art/crystal/ice-shard.webp'})
        js('localStorage.setItem("geode_crack_v2", arguments[0])', save)
    ask('POST', at + '/url', {'url': page + '/index.html'})
    time.sleep(9)
    js('document.querySelector("[data-testid=title-play]")?.click()')
    time.sleep(6)
    for step in steps:
        if step[0] == '=':
            with open(os.path.join(out, step[1:] + '.png'), 'wb') as f:
                f.write(base64.b64decode(ask('GET', at + '/screenshot')))
        elif step[0] == '+':
            time.sleep(float(step[1:]))
        elif step[0] == '!':
            print(js(step[1:]))
        else:
            if not js('const e = document.querySelector(`[data-testid="${arguments[0]}"]`); e?.click(); return !!e', step):
                print('not there:', step)
            time.sleep(3)
    ask('DELETE', at)
finally:
    driver.terminate()
