"""Offline consistency checks for the 2026 Beijing Marathon pacer dossier."""
import collections, json, pathlib, re, xml.etree.ElementTree as ET
ROOT=pathlib.Path(__file__).resolve().parent.parent
errors=[]
roster=json.loads((ROOT/'roster.json').read_text())
profiles=json.loads((ROOT/'people.json').read_text())['profiles']
ids={p['id'] for p in profiles}
if len(profiles)!=80 or len(ids)!=80:errors.append('Expected 80 unique profile IDs')
if len({p['name'] for p in profiles})!=79:errors.append('Expected 79 unique names; duplicate Wang Nan has two profiles')
if len({p['targetTime'] for p in profiles})!=16:errors.append('Expected 16 target groups')
counts=collections.Counter(p['timingBasis'] for p in profiles)
if counts!={'净计时':72,'枪时':8}:errors.append(f'Unexpected timing basis counts: {counts}')
if sum(p['targetTime']!=p['publicNoticeTargetTime'] for p in profiles)!=2:errors.append('Expected two assignment changes')
for p in profiles:
 rp=next((r for r in roster['people'] if r['id']==p['id']),None)
 if rp is None:errors.append(f'Missing roster row {p["id"]}');continue
 for k in ('name','gender','targetTime','publicNoticeTargetTime','departureZone','timingBasis','officialListedPB'):
  if p.get(k)!=rp.get(k):errors.append(f'{p["id"]} mismatch {k}')
 if not (ROOT/'profiles'/f'{p["id"]}.md').exists():errors.append(f'Missing profile markdown {p["id"]}')
# Explicitly protect known same-name and revision cases.
byid={p['id']:p for p in profiles}
if not (byid['bj2026-046']['gender']=='男' and byid['bj2026-046']['targetTime']=='4:15:00' and byid['bj2026-054']['gender']=='女' and byid['bj2026-054']['targetTime']=='4:45:00'):errors.append('Check the two Wang Nan identities')
if not (byid['bj2026-029']['targetTime']=='3:45:00' and byid['bj2026-035']['targetTime']=='3:30:00'):errors.append('Check Tang/Diao revised assignments')
for f in ROOT.rglob('*.md'):
 for link in re.findall(r'\]\(([^)]+)\)',f.read_text()):
  if re.match(r'^(https?://|#|mailto:)',link):continue
  target=f.parent/link.split('#')[0]
  if not target.exists():errors.append(f'Broken local link {f.relative_to(ROOT)} -> {link}')
for f in ROOT.rglob('*.json'):
 try:json.loads(f.read_text())
 except Exception as e:errors.append(f'Invalid JSON {f.relative_to(ROOT)}: {e}')
for f in (ROOT/'assets').glob('*.svg'):
 try:ET.parse(f)
 except Exception as e:errors.append(f'Invalid SVG {f.relative_to(ROOT)}: {e}')
print(json.dumps({'status':'PASS' if not errors else 'FAIL','profiles':len(profiles),'uniqueNames':len({p['name'] for p in profiles}),'groups':len({p['targetTime'] for p in profiles}),'timingBasis':counts,'localMarkdownLinks':'checked','json':'checked','svgXml':'checked','errors':errors},ensure_ascii=False,indent=2))
raise SystemExit(bool(errors))
