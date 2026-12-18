from pathlib import Path
import json,shutil
out=Path('Fieldlab-Grounds-20.html')
src=Path('src')
scripts=[Path('v14/three.min.js').read_text(),'const CLIPS='+Path('v14/clips.json').read_text()]+[(src/(name+'.js')).read_text() for name in 'rig arena terrain motor rise-reference ragdoll impact fall chaos gust pit breakaway pendulum grounds trial ui display logger main'.split()]
page=(src/'shell.html').read_text().replace('<!-- SCRIPTS -->','\n'.join('<script>\n'+script+'\n</script>' for script in scripts))
out.write_text(page)
site=Path('.')
if (site/'worker/api.js').exists():
    (site/'worker/index.js').write_text('const page='+json.dumps(page)+';\n'+(site/'worker/api.js').read_text())

