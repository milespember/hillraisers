"""Create a new, stand-alone Mac game folder from a verified dist."""
import argparse, shutil, subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('folder',type=Path,help='a new directory outside the source tree')
out=parser.parse_args().folder.resolve()
if out.exists() or out==root or root in out.parents:
    parser.error('Choose a new folder outside the source tree')
subprocess.run(['node','tools/verify-city.mjs'],check=True,cwd=root)
shutil.copytree(root/'dist',out/'Game')
for f in ('Play Hill Raisers.command','run.py'):
    shutil.copy2(root/'tools'/'launcher'/f,out/f)
(out/'Play Hill Raisers.command').chmod(0o755)
(out/'Read me.md').write_text((root/'README.md').read_text().replace('](public/','](Game/'))
shutil.copy2(root/'CITY-UPDATES.md',out/'CITY-UPDATES.md')
for file in ('city-audit.json','city-sync.json','city.lock.json'):
    shutil.copy2(root/file,out/file)
print('Created',out)
