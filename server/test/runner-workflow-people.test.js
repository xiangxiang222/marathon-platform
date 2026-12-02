'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readProfileData}=require('../src/content');

test('the dated forty-person collection pairs a runner-specific introduction with dated performances',()=>{
  const {profiles}=readProfileData('athleteFeature');
  assert.equal(profiles.length,40);
  assert.equal(new Set(profiles.map(p=>p.reader?.intro)).size,40);
  for(const person of profiles){
    assert.ok(person.reader.intro.length>=25,person.name);
    assert.ok(person.reader.marks.some(row=>row.date && row.mark && row.venue),person.name);
    assert.ok(person.sources.some(source=>source.url.includes(person.worldAthleticsId)));
    assert.ok(person.article.body.length>300,person.name);
  }
});

test('the eighty Beijing pacers show the assembled group, starting corral and clock, keeping the original notice for editors',()=>{
  const {profiles}=readProfileData('pacer');
  const rows=profiles.map(p=>({p,task:p.assignments.find(a=>a.raceId==='1000452015')})).filter(r=>r.task);
  assert.equal(rows.length,80);
  assert.equal(rows.filter(r=>r.task.timingBasis==='枪时').length,8);
  assert.equal(rows.filter(r=>r.task.timingBasis==='净计时').length,72);
  for(const {p,task} of rows){
    assert.match(task.departureZone,/^[A-F]$/);
    assert.equal(task.status,'assembled');
    assert.ok(task.publicNoticeTargetTime);
    assert.ok(task.sourceUrl);
    assert.ok(p.article.body.includes(task.pace));
    assert.ok(p.article.body.includes(task.timingBasis));
    assert.ok(p.article.body.includes(task.departureZone + '区'));
  }
  const t=name=>rows.find(r=>r.p.name===name).task;
  assert.equal(t('汤敬刚').targetTime,'3:45');assert.equal(t('刁文亮').targetTime,'3:30');
  assert.equal(t('汤敬刚').publicNoticeTargetTime,'3:30');
  assert.equal(new Set(rows.filter(r=>r.p.name==='王楠').map(r=>r.p.id)).size,2);
});

test('race and target filters match the same assignment across all pages',async()=>{
  const os=require('node:os'),fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'runner-filters-'));
  const previous=process.env.MARATHON_DB;
  process.env.MARATHON_DB=path.join(dir,'app.db');
  const {app}=require('../src/index');
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  try{
    const result=await fetch('http://127.0.0.1:'+server.address().port+'/marathon/api/content/profiles?type=pacer&raceId=1000452015&targetTime=6%3A00&pageSize=2&page=2').then(res=>res.json());
    assert.equal(result.total,8);assert.equal(result.profiles.length,2);
    assert.ok(result.profiles.every(p=>p.assignments.some(a=>a.raceId==='1000452015'&&a.targetTime==='6:00')));
    assert.equal(result.meta.targetTimes.length,16);
  }finally{
    await new Promise(resolve=>server.close(resolve));require('../src/db').getDb().close();
    if(previous===undefined)delete process.env.MARATHON_DB;else process.env.MARATHON_DB=previous;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('Guangzhou 2026 has a separately selectable named notice and keeps its clock and event identity',()=>{
  const {profiles}=readProfileData('pacer'),rows=profiles.filter(p=>p.assignments.some(a=>a.raceId==='1000483000'));
  assert.equal(rows.length,82);
  assert.equal(new Set(rows.map(p=>p.assignments[0].targetTime)).size,14);
  assert.equal(rows.filter(p=>p.assignments[0].timingBasis==='枪时').length,10);
  assert.equal(rows.filter(p=>p.assignments[0].timingBasis==='净计时').length,72);
  assert.ok(rows.every(p=>p.assignments[0].status==='provisional' && !p.personalBest));
  assert.equal(new Set(profiles.filter(p=>p.name==='陈代华').map(p=>p.id)).size,2);
});
