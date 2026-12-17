"""Bake the archival project into a single offline browser build."""
import sys,subprocess,hashlib,tempfile
from pathlib import Path
D=Path(__file__).resolve().parent
three=Path(sys.argv[1]).resolve()
clips=Path(sys.argv[2]).resolve()
output=Path(sys.argv[3]).resolve()
assert hashlib.sha256(three.read_bytes()).hexdigest()=='170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa','Expected Three.js r160 build/three.min.js'
subprocess.run(['godot','--headless','--script','demo/bake.gd','--',str(clips)],cwd=D.parent,check=True,timeout=30)
src=['/*'+(D/'three-LICENSE').read_text()+'*/\n'+three.read_text(),
     'const CLIPS='+clips.read_text()+',TABLE='+(D.parent/'reference/response.json').read_text()]
src.extend((D/f'{s}.js').read_text() for s in ['arena','rig','motor','circuit','main'])
output.write_text((D/'shell.html').read_text().replace('<!-- SCRIPTS -->','\n'.join('<script>\n'+s+'\n</script>' for s in src)))
