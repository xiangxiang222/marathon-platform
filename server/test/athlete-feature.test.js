'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Database=require('better-sqlite3');
const express=require('express'),request=require('supertest');
const {mountContent}=require('../src/content');
const {installProfiles,publicDataset}=require('../src/content-profiles');
const feature=require('../../shared/china-marathon-feature.json');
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
