'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Database=require('better-sqlite3');
const express=require('express'),request=require('supertest');
const {mountContent}=require('../src/content');
const {installProfiles,publicDataset}=require('../src/content-profiles');
const { buildDivisionEdition } = require('../src/athlete-divisions');
const feature=require('../../shared/china-marathon-feature.json');
const edition = require('../../shared/china-marathon-divisions.json');
const divisionStories = require('../../shared/china-marathon-division-profiles.json');
const root=path.resolve(__dirname,'../..'),seconds=s=>s.split(':').reduce((n,v)=>n*60+Number(v),0);
test('dated PB collection has 40 evidence-linked identities and keeps activity separate from PB validity',()=>{
 assert.equal(feature.athletes.length,40);
 assert.equal(new Set(feature.athletes.map(p=>p.worldAthleticsId)).size,40);
 for(const gender of ['men','women']){
  const rows=feature.athletes.filter(p=>p.gender===gender);
  assert.equal(rows.length,20);
  for(const [i,p] of rows.entries()){
   const asOf=p.feature.asOf;
   const activityStart=String(Number(asOf.slice(0,4))-2)+asOf.slice(4);
   if(i)assert.ok(seconds(rows[i-1].personalBest)<=seconds(p.personalBest));
   assert.ok(p.eventDate<=asOf,p.name);
   assert.equal(asOf,feature.rankingDates[gender],p.name);
   const recent=p.feature.activityEvidence.filter(e=>e.date>=activityStart&&e.date<=asOf&&e.mark!=='DNS');
   assert.ok(recent.length,p.name);
   if(gender==='women')assert.ok(recent.some(e=>e.discipline==='全程马拉松'&&/^\d+:\d{2}:\d{2}$/.test(e.mark)),p.name);
   const ids=new Set(p.sources.map(s=>s.id));
   for(const match of p.article.body.matchAll(/\[(S\d+)\]/g))assert.ok(ids.has(match[1]),p.name+': '+match[1]);
   assert.ok(p.feature.sourceCard.facts.length,p.name);
   assert.ok(fs.existsSync(path.join(root,'web/public',p.feature.graphicUrl.replace('/marathon/',''))),p.name);
  }
 }
 const sun=[...feature.athletes,...feature.unrankedAthletes].find(p=>p.worldAthleticsId==='14265279');assert.equal(sun.personalBest,'2:27:55');assert.equal(sun.eventDate,'2012-11-25');assert.ok(sun.feature.activityEvidence.some(e=>e.date==='2024-12-22'&&e.mark==='3:03:45'));
 const tied=feature.athletes.filter(p=>['14714456','14839796'].includes(p.worldAthleticsId));assert.deepEqual(tied.map(p=>p.pbRank),[14,14]);
});

test('unranked women retain their public story links without appearing on the PB list',async()=>{
 const db=new Database(':memory:');
 installProfiles(db);
 const app=express();
 mountContent(app,{BASE:'/marathon',getDb:()=>db,userFrom:()=>null,requireAdmin:()=>false});
 const endpoint='/marathon/api/content/profiles';
 const oldIds=['athlete-14264959','athlete-women-8','athlete-women-11','athlete-women-13'];
 try{
  const {body:list}=await request(app).get(endpoint).query({type:'athlete',collection:'china-marathon',gender:'women'}).expect(200);
  assert.equal(list.total,20);
  assert.equal(list.meta.asOf,'2026-12-07');
  assert.ok(list.profiles.every(p=>!oldIds.includes(p.id)));
  assert.deepEqual(list.profiles.slice(-4).map(p=>[p.name,p.pbRank]),
   [['许双双',17],['郑小倩',18],['沈妮',19],['杨以婷',19]]);
  assert.equal(list.meta.unrankedAthletes,undefined);
  for(const id of oldIds){
   const saved=feature.unrankedAthletes.find(p=>p.id===id);
   assert.ok(saved,id);
   const {body:{profile}}=await request(app).get(endpoint+'/'+id).expect(200);
   assert.equal(profile.article.body,saved.article.body);
   assert.equal(profile.personalBest,saved.personalBest);
   assert.ok(!profile.pbRank,id);
  }
  const edited=feature.unrankedAthletes.find(p=>p.id===oldIds[0]);
  db.prepare('INSERT INTO content_profiles(id,type,origin,public_state,published_patch,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(edited.id,'athlete','collected','published',JSON.stringify({bio:'补充资料'}),'test','2026-12-07','2026-12-07');
  const {body:{profile}}=await request(app).get(endpoint+'/'+edited.id).expect(200);
  assert.equal(profile.bio,'补充资料');
  assert.equal(profile.article.body,edited.article.body);
  db.prepare("UPDATE content_profiles SET public_state='archived' WHERE id=?").run(edited.id);
  await request(app).get(endpoint+'/'+edited.id).expect(404);
 }finally{db.close();}
});

test('prose edits and withdrawals respect the dated collection result evidence',()=>{
 const db=new Database(':memory:');try{installProfiles(db);const base=feature.athletes[0];db.prepare('INSERT INTO content_profiles(id,type,origin,public_state,published_patch,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(base.id,'athlete','collected','published',JSON.stringify({personalBest:'2:00:00',gender:'women',article:{title:'编辑修订',body:'编辑补充正文'}}),'test','2026-11-17','2026-11-17');const publicProfile=publicDataset(db,'athlete',{meta:{},profiles:[base]}).profiles[0];assert.equal(publicProfile.article.title,'编辑修订');assert.equal(publicProfile.personalBest,base.personalBest);assert.equal(publicProfile.gender,base.gender);assert.equal(publicProfile.pbRank,base.pbRank);db.prepare("UPDATE content_profiles SET public_state='archived' WHERE id=?").run(base.id);assert.equal(publicDataset(db,'athlete',{meta:{},profiles:[base]}).profiles.length,0);}finally{db.close();}
});

test('division rankings use cutoff-day identity, recent full finishes and stable tied places', () => {
  const profile = (index, overrides = {}) => ({
    profileId: 'athlete-test-' + index,
    gender: 'women',
    status: 'amateur',
    identity: { asOf: '2026-12-08' },
    pb: { mark: '2:59:00', date: '2026-09-0' + (index % 9 + 1) },
    activity: { date: '2026-11-01' },
    ...overrides,
  });
  const rows = [
    profile(1, { pb: { mark: '2:50:00', date: '2026-01-01' } }),
    profile(2, { pb: { mark: '2:50:00', date: '2025-12-01' } }),
    ...Array.from({ length: 23 }, (_, index) => profile(index + 3)),
    profile(30, { status: 'transition' }),
    profile(31, { activity: { date: '2024-12-07' } }),
    profile(32, { identity: { asOf: '2026-12-08', effectiveFrom: '2027-01-01' } }),
  ];
  const data = buildDivisionEdition({ ...edition, athletes: rows });
  const publicProfiles = rows.map(row => ({ id: row.profileId, gender: row.gender }));
  const result = data.list('amateur', publicProfiles);
  assert.equal(result.meta.coverage.women, 20);
  assert.deepEqual(result.profiles.slice(0, 3).map(row => [row.id, row.divisionRank]),
    [['athlete-test-2', 1], ['athlete-test-1', 1], ['athlete-test-18', 3]]);
  assert.ok(!result.profiles.some(row => Number(row.id.split('-').at(-1)) >= 30));
  const filtered = data.list('amateur', publicProfiles.filter(row => row.id !== 'athlete-test-2'));
  assert.equal(filtered.profiles[0].divisionRank, 1);
  assert.equal(filtered.profiles[1].divisionRank, 3);
  assert.equal(filtered.meta.coverage.women, 19);
  assert.equal(data.enrich({ id: 'athlete-test-30' }).competitionIdentity.status, 'transition');
  assert.equal(data.enrich({ id: 'athlete-test-30' }).divisionRanking, undefined);
});

test('published division lists expose audited evidence and preserve old links and rank during search', async () => {
  const db = new Database(':memory:');
  installProfiles(db);
  const app = express();
  mountContent(app, { BASE: '/marathon', getDb: () => db, userFrom: () => null, requireAdmin: () => false });
  const endpoint = '/marathon/api/content/profiles';
  const params = { type: 'athlete', collection: 'china-marathon' };
  const candidates = new Set();
  const reviewed = new Map();
  for (const row of edition.athletes) {
    assert.ok(!reviewed.has(row.profileId), row.name);
    reviewed.set(row.profileId, row);
  }
  const athleticsIds = edition.athletes.flatMap(row => row.worldAthleticsId ? [row.worldAthleticsId] : []);
  assert.equal(new Set(athleticsIds).size, athleticsIds.length);
  try {
    for (const division of ['professional', 'amateur']) {
      for (const gender of ['men', 'women']) {
        const { body: list } = await request(app).get(endpoint).query({ ...params, division, gender }).expect(200);
        assert.ok(list.total > 0, division + ' ' + gender);
        assert.equal(list.meta.coverage[gender], list.total);
        assert.equal(list.meta.selectedDivision, division);
        assert.equal(list.meta.asOf, edition.asOf);
        assert.ok(list.meta.candidateScope);
        for (const row of list.profiles) {
          assert.ok(!candidates.has(row.id), row.id);
          candidates.add(row.id);
          assert.equal(row.gender, gender);
          assert.equal(row.competitionIdentity.status, division);
          assert.match(row.competitionIdentity.sourceUrl, /^https:\/\//);
          assert.match(row.divisionRanking.sourceUrl, /^https:\/\//);
          assert.equal(row.divisionRank, row.divisionRanking.rank);
          const entry = reviewed.get(row.id);
          for (const result of [entry.pb, entry.activity]) {
            assert.match(result.mark, /^\d:[0-5]\d:[0-5]\d$/);
            assert.match(result.date, /^\d{4}-\d{2}-\d{2}$/);
            assert.match(result.sourceUrl, /^https:\/\//);
          }
          assert.ok(entry.activity.date >= edition.activityWindowStart && entry.activity.date <= edition.asOf);
        }
        if (list.total > 1) {
          const { body: next } = await request(app).get(endpoint).query({ ...params, division, gender, pageSize: 1, page: 2 }).expect(200);
          assert.equal(next.profiles[0].id, list.profiles[1].id);
          assert.equal(next.profiles[0].divisionRank, list.profiles[1].divisionRank);
        }
        const last = list.profiles.at(-1);
        const { body: search } = await request(app).get(endpoint).query({ ...params, division, gender, q: last.name, pageSize: 1 }).expect(200);
        assert.equal(search.profiles[0].id, last.id);
        assert.equal(search.profiles[0].divisionRank, last.divisionRank);
        assert.equal(search.meta.coverage[gender], list.total);
        const { body: { profile } } = await request(app).get(endpoint + '/' + last.id).expect(200);
        assert.deepEqual(profile.divisionRanking, last.divisionRanking);
      }
    }
    const { body: { total, profiles } } = await request(app).get(endpoint).query({ ...params, gender: 'women', division: 'unsupported' }).expect(200);
    assert.equal(total, 20);
    const zhu = profiles.find(row => row.name === '朱卿');
    assert.equal(zhu.pbRank, 14);
    assert.equal(zhu.personalBest, '2:27:26');
    assert.equal(zhu.competitionIdentity.status, 'transition');
    assert.ok(!candidates.has(zhu.id));

    const { body: { profile: he } } = await request(app).get(endpoint + '/athlete-14862415').expect(200);
    assert.equal(he.name, '何巫呷');
    assert.equal(he.personalBest, he.divisionRanking.mark);
    assert.equal(he.personalRecords.find(record => record.discipline === '全程马拉松').mark, he.personalBest);
    if (he.article) assert.doesNotMatch(he.article.body, /个人最佳.{0,15}2:38:30/);
    const { body: { profile: li } } = await request(app).get(endpoint + '/athlete-14326996').expect(200);
    assert.equal(li.name, '李子成');
    assert.equal(li.divisionRanking.mark, '2:11:49');
    assert.match(li.competitionIdentity.pbIdentityLabel, /山东省体工队/);

    const { body: before } = await request(app).get(endpoint).query({ ...params, division: 'professional', gender: 'men' }).expect(200);
    const first = before.profiles[0];
    db.prepare('INSERT INTO content_profiles(id,type,origin,public_state,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?)')
      .run(first.id, 'athlete', 'collected', 'archived', 'test', edition.asOf, edition.asOf);
    const { body: after } = await request(app).get(endpoint).query({ ...params, division: 'professional', gender: 'men' }).expect(200);
    assert.equal(after.total, before.total - 1);
    assert.deepEqual(after.profiles.map(row => [row.id, row.divisionRank]),
      before.profiles.slice(1).map(row => [row.id, row.divisionRank]));
    await request(app).get(endpoint + '/' + first.id).expect(404);
  } finally {
    db.close();
  }
});

test('reviewed division stories use stable profile IDs and resolve every citation', async () => {
  const db = new Database(':memory:');
  installProfiles(db);
  const app = express();
  mountContent(app, { BASE: '/marathon', getDb: () => db, userFrom: () => null, requireAdmin: () => false });
  const endpoint = '/marathon/api/content/profiles';
  try {
    for (const [id, story] of Object.entries(divisionStories)) {
      assert.ok(edition.athletes.some(row => row.profileId === id), id);
      const { body: { profile } } = await request(app).get(endpoint + '/' + id).expect(200);
      assert.equal(profile.article.title, story.title);
      assert.equal(profile.article.editorial, true);
      const shortProfile = id === 'athlete-amateur-wang-le';
      assert.ok(profile.article.characterCount >= (shortProfile ? 700 : 2800), id);
      assert.ok(profile.article.characterCount <= 3350, id);
      const sourceIds = new Set(profile.sources.map(source => source.id));
      for (const [reference] of profile.article.body.matchAll(/S\d+(?=\])/g)) {
        assert.ok(sourceIds.has(reference), id + ' ' + reference);
      }
      assert.deepEqual(profile.article.photoReports, story.photoReports || []);
      assert.deepEqual(profile.article.figures, story.figures);
      assert.ok(story.figures.length >= 3, id);
      assert.ok(story.figures.length + Number(Boolean(story.portrait)) >= (shortProfile ? 4 : 5), id);
      if (story.portrait) assert.equal(profile.avatar, story.portrait.src);
      for (const photo of [...story.figures, ...(story.portrait ? [story.portrait] : [])]) {
        const file = path.join(root, 'web/public', photo.src.replace('/marathon/', ''));
        assert.equal(fs.readFileSync(file).subarray(8, 12).toString(), 'WEBP', photo.src);
        assert.ok(photo.credit && photo.sourceUrl, photo.src);
      }
    }
  } finally {
    db.close();
  }
});
