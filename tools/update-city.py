#!/usr/bin/env python3
"""Stage updates to the city in a fresh project tree. Never edits the working game."""
import argparse, json, re, shutil, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCK = json.loads((ROOT / 'city.lock.json').read_text())
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('stage', type=Path, help='new destination outside the source project')
parser.add_argument('--repo', type=Path, help='existing local clone, offline unless --fetch is used')
parser.add_argument('--fetch', action='store_true', help='fetch upstream HEAD into local clone')
parser.add_argument('--ref', help='specific revision available in clone, defaults to fetched HEAD or local HEAD')
parser.add_argument('--resolutions', type=Path, help='reviewed replacement files, in source-relative paths')
args = parser.parse_args()
stage = args.stage.resolve()
if ROOT == stage or ROOT in stage.parents or stage.exists():
    parser.error('choose a new folder outside the current source tree')
if args.ref and args.ref.startswith('-'):
    parser.error('invalid ref')
tmp = tempfile.TemporaryDirectory()
scratch = Path(tmp.name)
repo = args.repo.resolve() if args.repo else scratch / 'upstream'
if not args.repo:
    subprocess.run(['git','clone','--bare',LOCK['url'],repo],check=True)
def git(*cmd):
    return subprocess.check_output(['git','-C',repo,*cmd])
if args.fetch:
    git('fetch','--no-tags',LOCK['url'],'HEAD')
base = LOCK['revision']
ref = args.ref or ('FETCH_HEAD' if args.fetch else 'HEAD')
tip = git('rev-parse','--verify',ref+'^{commit}').decode().strip()
git('merge-base','--is-ancestor',base,tip)
def tree(rev):
    result = {}
    for rec in git('ls-tree','-r','-z',rev).split(b'\0'):
        if not rec: continue
        header,raw = rec.split(b'\t',1)
        mode,typ,oid = header.split()
        name = raw.decode()
        if '..' in Path(name).parts or name.startswith('/'): raise ValueError(name)
        result[name] = (mode,oid)
    return result
old, new = tree(base), tree(tip)
changed = sorted(f for f in set(old)|set(new) if old.get(f)!=new.get(f))
print('Staging',base,'->',tip,len(changed),'upstream changes')
def ignore(path,names):
    return {'.git','node_modules','dist','.DS_Store','.vite','city-sync.json'}
shutil.copytree(ROOT,stage,ignore=ignore,symlinks=True)
report = dict(base=base,target=tip,updated=[],merged=[],removed=[],resolved=[],excluded=[],conflicts=[],review=[])
batch = subprocess.Popen(['git','-C',repo,'cat-file','--batch'],stdout=subprocess.PIPE,stdin=subprocess.PIPE)
def blob(entry):
    if not entry: return None
    if entry[0] not in (b'100644',b'100755'): raise ValueError('Review non-regular upstream file')
    batch.stdin.write(entry[1]+b'\n')
    batch.stdin.flush()
    key,typ,size = batch.stdout.readline().split()
    assert key == entry[1] and typ == b'blob'
    data = batch.stdout.read(int(size))
    assert batch.stdout.read(1) == b'\n'
    return data
def merge(local,prior,remote):
    if None in (local,prior,remote) or any(b'\0' in d for d in (local,prior,remote)): return None
    for name,data in zip(('game','base','upstream'),(local,prior,remote)):
        (scratch/name).write_bytes(data)
    m = subprocess.run(['git','merge-file','-p','game','base','upstream'],cwd=scratch,stdout=subprocess.PIPE)
    return m.stdout if m.returncode == 0 else None
def integrate(f,before,after):
    p = stage/f
    if p.is_symlink() or p.resolve()!=p: raise ValueError('Refusing symlink '+f)
    here = p.read_bytes() if p.exists() else None
    if here==after: return
    action='updated'
    if here != before:
        action='merged'
        data=merge(here,before,after)
        if data is None:
            replacement=args.resolutions/f if args.resolutions else None
            if not replacement or not replacement.is_file():
                report['conflicts'].append(f)
                return
            data=replacement.read_bytes()
            if re.search(rb'^(<<<<<<< |>>>>>>> )',data,re.M): raise ValueError('Conflict markers in '+f)
            action='resolved'
        after=data
    if after is None:
        p.unlink()
        action='removed'
    else:
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(after)
    report[action].append(f)
for f in changed:
    # Keep the racing HUD and motorcycle controls. The interactive cab
    # requires the upstream rider, journey UI and passenger traffic model.
    if f.startswith('src/features/cab/') or f=='src/features/cars/fares.ts':
        report['excluded'].append(f)
    elif f.startswith(('src/','public/')) or f in ('LICENSE','DATA-LICENSE.md'):
        before,after = blob(old.get(f)),blob(new.get(f))
        integrate(f,before,after)
        if f in ('LICENSE','DATA-LICENSE.md'): integrate('public/bay/'+f,before,after)
    else:
        report['review'].append(f)
# All public upstream assets must be byte-identical, even if Git only
# changed their producers. Detect missing or drifted files on a no-op run.
for f,entry in new.items():
    if not f.startswith('public/'): continue
    p=stage/f
    if p.is_file() and p.read_bytes()==blob(entry): continue
    if f not in report['conflicts']: report['conflicts'].append(f)
batch.stdin.close()
if batch.wait(): raise RuntimeError('git cat-file failed')
(stage/'city-sync.json').write_text(json.dumps(report,indent=2)+'\n')
if report['conflicts']:
    raise SystemExit('Unresolved, lock unchanged. Resolve into --resolutions and use another stage: '+str(report['conflicts']))
for name in ('README.md','PLAY.md'):
    p=stage/name
    if p.exists(): p.write_text(p.read_text().replace('/tree/'+base,'/tree/'+tip))
LOCK['revision']=tip
(stage/'city.lock.json').write_text(json.dumps(LOCK,indent=2)+'\n')
print('Check city-sync.json, especially review and merged. Rebuild terrain and run tests before promoting.')
