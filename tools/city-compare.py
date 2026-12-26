"""Make a portable before/after review from two city-drive or clearance runs and the geometry audit."""
import argparse, base64, json
from pathlib import Path
cli=argparse.ArgumentParser(description=__doc__)
for arg in ('before','after','output'):cli.add_argument(arg,type=Path)
cli.add_argument('--clearance',action='store_true',help='compare clearance-test camera stops')
args=cli.parse_args()
root=Path(__file__).resolve().parents[1]
a=json.loads((root/'city-audit.json').read_text())
locations={'Conzelman':'Conzelman Road','Bristol':'The Bristol','Fourteenth':'14th Avenue','Noriega':'Noriega Street','NobHill':'Nob Hill','Market':'Market Street'}
if args.clearance:
    locations={'clearance-'+k:name for k,name in [
        ('jackson','Jackson St'), ('davis','Davis St'), ('drumm','Drumm St'),
        ('plaza','Davis at the plaza'), ('wharf','The Embarcadero'), ('clay','Clay St'),
        ('front','Front St'), ('court','Davis Court'), ('howard','Howard St')]}
def image(folder,name):
    return 'data:image/jpeg;base64,'+base64.b64encode((folder/(name+'.jpg')).read_bytes()).decode()
pics=[[name,image(args.before,k),image(args.after,k)] for k,name in locations.items()]
def metrics(r):
    return [r['over8pct'],r['intermediate']['over8pct'],r['buildings']['gapOver5cm'],r['cars']['sinkOver4cm'],r['cars']['hoverOver8cm'],r['cars']['rollOver15pct']]
labels=['Street sections above 8% cross slope','Midpoint checks above 8%','Foundation gaps over 5 cm','Parked cars sinking over 4 cm','Parked cars floating over 8 cm','Parked cars with over 15% lateral tilt']
rows=''.join(f'<tr><td>{label}</td><td>{before:,}</td><td>{after:,}</td></tr>' for label,before,after in zip(labels,metrics(a['original']),metrics(a['corrected'])))
page="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hill Raisers SF · City inspection</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b1014;color:#f2f4f0;font:16px/1.5 system-ui}
main{width:min(1050px,93%);margin:4vh auto 7vh}header{display:flex;align-items:baseline;justify-content:space-between}
small,th{font:700 12px ui-monospace,monospace;letter-spacing:.09em;text-transform:uppercase;color:#aab4b6}
header small:first-child{color:#d4fb48}h1,h2{line-height:1.08;letter-spacing:-.04em}h1{font-size:clamp(32px,5vw,56px);margin:.35em 0}
nav{display:flex;gap:6px;flex-wrap:wrap;margin:20px 0 12px}
button{background:#182328;border:1px solid #35434b;padding:9px 13px;border-radius:5px;color:#e3e6e3;font:600 14px system-ui;cursor:pointer}
button[aria-pressed=true]{background:#d4fb48;border-color:#d4fb48;color:#09140c}
section{position:relative;overflow:hidden;border-radius:7px;aspect-ratio:1.6;--split:50%}
img{display:block;position:absolute;width:100%;height:100%}
#old{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
#slide{position:absolute;inset:0;opacity:0;cursor:ew-resize;margin:0;width:100%;height:100%}
section:focus-within{outline:3px solid #d4fb48}i{position:absolute;top:0;bottom:0;left:var(--split);width:2px;background:#fff}
i:after{position:absolute;top:50%;left:1px;transform:translate(-50%,-50%);content:'↔';color:#111;font:700 23px system-ui;background:white;border-radius:50%;padding:4px 9px}
span{position:absolute;bottom:14px;padding:6px 12px;background:#101920ed;font-weight:700;font-size:13px;border-radius:4px}
#a{left:14px}#b{right:14px;color:#d4fb48}p{color:#aebcc0;max-width:82ch;font-size:15px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{border-bottom:1px solid #374149;padding:10px 5px;text-align:right}
td:first-child,th:first-child{text-align:left}td:last-child{color:#d4fb48;font-weight:700}
</style>
<main><header><small>Hill Raisers SF</small><small>City build · REVISION</small></header>
<h1>Street-level inspection</h1>
<p>Pick a location and drag the divider to compare the same viewpoint. Traffic and pedestrians vary between rides.</p>
<nav aria-label="Locations"></nav>
<section><img id="new" alt="Updated game"><img id="old" alt="Previous game"><i></i><span id="a">Before</span><span id="b">After</span><input id="slide" aria-label="Before and after divider" type="range" min="0" max="100" value="50"></section>
<h2>Citywide checks</h2>
<table><thead><tr><th>Flagged samples</th><th>Before</th><th>After</th></tr></thead><tbody>ROWS</tbody></table>
<p>FOOTNOTE</p>
<p>The numbers compare original and corrected geometry for the pinned city revision. The street images show the previous and updated releases. See the accompanying JSON audit for locations that still need review.</p></main>
<script>
const pics=PICTURES, nav=document.querySelector('nav'), slider=document.querySelector('input')
slider.oninput=()=>document.querySelector('section').style.setProperty('--split',slider.value+'%')
for(const [name,before,after] of pics){
 const btn=document.createElement('button')
 btn.textContent=name
 btn.onclick=()=>{
  for(const other of nav.children)other.setAttribute('aria-pressed',String(other===btn))
  document.querySelector('#old').src=before
  document.querySelector('#new').src=after
  slider.value=50
  slider.oninput()
 }
 nav.appendChild(btn)
}
nav.firstChild.click()
</script></html>"""
note=f"""{a['sections']:,} road sections and {a['midpoints']:,} additional midpoints were checked, along with {a['corrected']['buildings']['checked']:,} eligible building footprints. The parking check retained {a['corrected']['cars']['parked']:,} of {a['original']['cars']['parked']:,} spaces. {a['repairs']['impossibleSpaces']:,} spaces were excluded from both the visible city and its collision model. The figures cover sampled surfaces and parked vehicles. They do not measure every moving vehicle or structure."""
if args.clearance:
    f=a['footbridges']
    page=page.replace('Street-level inspection','Footbridge clearance').replace(
        '<th>Flagged samples</th><th>Before</th><th>After</th>', '<th>Pedestrian bridge check</th><th>Count</th>')
    rows=''.join(f'<tr><td>{label}</td><td>{value:,}</td></tr>' for label,value in [
        ('Paved street samples',f['pavementSamples']),('Low sections removed',len(f['low'])),
        ('Adjoining sections removed to prevent unsupported ends',len(f['linked'])),
        ('Posts removed from lanes under retained spans',len(f['posts']))])
    minimum=f"{f['minimumKept']:.2f} m" if f['minimumKept'] is not None else 'no measured crossings'
    note=(f"Of {f['spans']} imported pedestrian sections, {f['kept']} remain. "
          f"The lowest sampled gap over a street on a retained span was {minimum}. "
          f"The game targets {f['clearance']:.2f} m for traffic. These are in-game measurements.")
args.output.write_text(page.replace('REVISION',a['revision'][:7]).replace('ROWS',rows).replace('FOOTNOTE',note).replace('PICTURES',json.dumps(pics)))
