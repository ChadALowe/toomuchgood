#!/usr/bin/env python3
"""Pack the game code and models into one playable file: index.html."""
import base64, pathlib, subprocess

root = pathlib.Path(__file__).resolve().parent
bundle = root / 'bundle.js'
subprocess.run(['npx', 'esbuild', 'src/main.js', '--bundle', '--format=esm', '--minify',
                f'--outfile={bundle}', '--log-level=warning'], check=True, cwd=root)
b64 = lambda name: base64.b64encode((root / 'models' / f'{name}.glb').read_bytes()).decode()
js = f'const PIG_GLB="{b64("pig")}",PROPS_GLB="{b64("props")}",APE_GLB="{b64("gorilla")}",MAN_GLB="{b64("man")}";\n' + bundle.read_text()
js = js.replace('</script', '<\\/script')
html = (root / 'src' / 'template.html').read_text().replace('<script>/*BUNDLE*/</script>', '<script type="module">' + js + '</script>')
(root / 'index.html').write_text(html)
bundle.unlink()
print('Built index.html')
