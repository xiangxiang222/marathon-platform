/* Assemble reviewed writing; this command never generates biography prose. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),DIR=path.join(ROOT,'docs/editorial/china-marathon-20261117'),AS_OF='2026-11-17';
const read=(file)=>JSON.parse(fs.readFileSync(file,'utf8'));
const rows=(file)=>{const p=path.join(DIR,file);if(!fs.existsSync(p))return [];const d=read(p);return Array.isArray(d)?d:d.athletes||[];};
const roster=read(path.join(DIR,'research-roster.json'));
const old=[...read(path.join(ROOT,'shared/elite-athletes-history.json')).athletes,...read(path.join(ROOT,'shared/elite-athletes.json')).athletes];
const oldById=new Map(old.map(p=>[String(p.worldAthleticsId||p.sources?.find(s=>s.url?.includes('/athletes/'))?.url.match(/(?:athlete=|-)(\d+)$/)?.[1]),p]));
const authors=[...rows('men-secondary.json'),...rows('women-secondary.json'),...rows('men-editorial.json'),...rows('women-research.json')];
for(const f of fs.readdirSync(DIR).filter(f=>/^woman-\d+\.json$/.test(f))){const d=read(path.join(DIR,f));authors.push(d);}
const authored=new Map(authors.map(p=>[String(p.worldAthleticsId),p]));
const cards=new Map([...rows('men-research.json'),...rows('women-secondary-cards.json'),...rows('women-research.json')].map(p=>[String(p.worldAthleticsId),p]));
const sec=s=>String(s).split(':').reduce((n,v)=>n*60+Number(v),0);
const months={JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
function date(raw){if(/^\d{4}-\d{2}-\d{2}$/.test(raw||''))return raw;const m=String(raw||'').match(/^(\d{1,2}) ([A-Z]{3}) (\d{4})$/);return m?`${m[3]}-${months[m[2]]}-${m[1].padStart(2,'0')}`:'';}
function chineseDate(value) { const [year,month,day]=value.split('-').map(Number); return `${year}年${month}月${day}日`; }
function sourcesFor(a,c,r){const result=[],urls=new Set();for(const s of a.sources||c.sources||[]){if(!s?.url||urls.has(s.url))continue;const u=new URL(s.url);assert.equal(u.protocol,'https:',r.name);urls.add(s.url);result.push({...s,id:'S'+String(s.id||result.length+1).replace(/^S/,''),title:s.title||'公开资料'});}for(const s of r.sources||[]){if(urls.has(s.url))continue;urls.add(s.url);result.push({...s,id:'S'+(result.reduce((n,s)=>Math.max(n,Number(s.id.slice(1))||0),0)+1)});}return result;}
function assemble(r, asOf = AS_OF) {
 const id=String(r.worldAthleticsId),a=authored.get(id),c=cards.get(id)||a;
 assert.ok(a?.article?.body||a?.body,`Missing reviewed article: ${r.name} (${id})`);
 if (asOf === AS_OF) assert.ok((r.activityEvidence||[]).some(e=>e.date>=roster.activityWindowStart&&e.date<=AS_OF&&e.mark!=='DNS'),`Missing activity: ${r.name}`);
 const base={...(oldById.get(id)||{})};
 const article={...(a.article||{title:a.title,lead:a.lead,body:a.body})};
 article.body=article.body.replace(/〔(\d+)〕/g,'[S$1]').replace(/\[(\d+)\]/g,'[S$1]');article.version=3;article.updatedAt=asOf;
 article.characterCount=(article.body.match(/[\p{Script=Han}]/gu)||[]).length;
 const sources=sourcesFor(a,c,r),ids=new Set(sources.map(s=>s.id));for(const hit of article.body.matchAll(/\[(S\d+)\]/g))assert.ok(ids.has(hit[1]),`${r.name}: citation ${hit[1]} is unbound`);
 let progression=base.seasonProgression||[];
 const rawFile=path.join(DIR,'evidence',id+'.json');
 // Explicit evidence remains in the research bundle; existing official-cache
 // progression is retained with its original source URL and capture date.
 if(!progression.length&&Array.isArray(c.seasonProgression||c.recordEvidence?.marathonProgression))progression=(c.seasonProgression||c.recordEvidence.marathonProgression).map(v=>({...v,year:Number(v.year||v.season),date:date(v.date),sourceUrl:sources[0]?.url}));
 progression=progression.filter(v=>!v.notLegal&&v.date&&v.date<=asOf);
 if (asOf !== AS_OF) {
   const result = {year:Number(r.pbDate.slice(0,4)),mark:r.personalBest,date:r.pbDate,event:r.pbVenue,venue:r.pbVenue,sourceUrl:r.pbSourceUrl};
   const season = progression.find(v => v.year === result.year);
   if (!season || season.mark !== result.mark) {
     progression = progression.filter(v => v.year !== result.year).concat(result).sort((a,b) => a.year-b.year);
   }
 }
 if(!progression.length)progression=[{year:Number(r.pbDate.slice(0,4)),mark:r.personalBest,date:r.pbDate,event:r.pbVenue,venue:r.pbVenue,sourceUrl:r.pbSourceUrl}];
 const theme=a.theme||c.theme||a.editorial?.theme||c.editorialQuestions?.memorableTrait||article.title;
 const question=a.centralQuestion||c.centralQuestion||a.editorial?.centralQuestion||article.lead;
 return {...base,id:base.id||'athlete-'+id,worldAthleticsId:id,type:'athlete',name:r.name,nameEn:r.nameEn,gender:r.gender,profileKind:'editorial_athlete',rank:r.pbRank,pbRank:r.pbRank,displayOrder:r.displayOrder,rankingType:'personal_best',personalBest:r.personalBest,personalBestDisplay:r.personalBest,eventDate:r.pbDate,eventVenue:r.pbVenue,eventName:r.pbVenue,birthDate:r.birthDate||base.birthDate||'',article,sources,seasonProgression:progression,verifiedAt:asOf,
  personalRecords:(base.personalRecords||[]).filter(v=>v.discipline!=='全程马拉松').concat([{discipline:'全程马拉松',mark:r.personalBest,date:r.pbDate,venue:r.pbVenue,sourceUrl:r.pbSourceUrl}]),
  bio:article.lead,
  feature:{collectionId:'china-marathon-20261117',asOf,theme,centralQuestion:question,editorialAnswers:a.editorialAnswers||c.editorialAnswers||c.editorialQuestions||{memorableTrait:theme,definingRaceOrChoice:c.representativeRace||a.representativeRace||question,whyRead:c.readerValue||a.readerValue||article.lead},evidenceNote:'正文引注对应下方来源。成绩采用世界田联认可全马PB；近24个月正式参赛用于现役筛选。部分历年资料沿用2026-11-12官方快照，各来源列明实际核读状态。作者推算与资料不足之处在正文说明。',countryEvidence:r.countryEvidence,activityEvidence:r.activityEvidence,retirementReview:r.retirementReview||null,sourceCard:{facts:a.facts||c.facts||[],conflicts:a.conflicts||c.conflicts||a.conflictNotes||c.conflictNotes||[],boundaries:a.boundaries||c.boundaries||c.researchBoundary||article.evidenceBoundary||''},graphicUrl:'/marathon/images/athlete-feature/'+id+'.png',graphicAlt:r.name+'已收录全马年度最佳成绩图，详细数值见图中文字',graphicCaption:'世界田联已收录全马年度最佳；选取最多8个赛季。条长从零表示总用时，短条更快；空缺年份不代表没有参赛。数据出处见官方运动员资料。'}};
}
const athletes=roster.athletes.map(r=>assemble(r));
for(const gender of ['men','women']){const list=athletes.filter(p=>p.gender===gender);assert.equal(list.length,20);assert.equal(new Set(list.map(p=>p.worldAthleticsId)).size,20);for(let i=1;i<list.length;i++)assert.ok(sec(list[i-1].personalBest)<=sec(list[i].personalBest));}
assert.equal(new Set(athletes.map(p=>p.id)).size,40);

const reviewDir=path.join(DIR,'profiles');fs.mkdirSync(reviewDir,{recursive:true});
const index=['# 赛道人物 · 40人档案审稿目录','','资料截止2026-11-17。篇幅随公开材料调整；每篇的引注可直达原始来源。','','完整口径与排除依据见 [名单审计](ranking-audit.md)。',''];
for(const p of athletes){
 const filename=p.worldAthleticsId+'.md',sourceMap=new Map(p.sources.map(s=>[s.id,s.url]));
 const body=p.article.body.replace(/\[(S\d+)\]/g,(all,id)=>sourceMap.has(id)?'['+id+']('+sourceMap.get(id)+')':all);
 fs.writeFileSync(path.join(reviewDir,filename),'# '+p.article.title+'\n\n'+p.article.lead+'\n\n'+body+'\n\n## 资料与出处\n\n'+p.sources.map(s=>'- ['+s.id+' · '+s.title+']('+s.url+')').join('\n')+'\n');
 index.push('- '+(p.gender==='men'?'男子':'女子')+' PB #'+p.pbRank+' · ['+p.article.title+'](profiles/'+filename+') · '+p.personalBest);
}
fs.writeFileSync(path.join(DIR,'profiles-index.md'),index.join('\n')+'\n');
fs.writeFileSync(path.join(DIR,'research-cards.json'),JSON.stringify({asOf:AS_OF,athletes:athletes.map(p=>({name:p.name,worldAthleticsId:p.worldAthleticsId,personalBest:p.personalBest,pbDate:p.eventDate,...p.feature,sources:p.sources}))},null,2)+'\n');
// Preserve the November research outputs and apply the reviewed women's ranking to the public edition.
const editionDate = '2026-12-02';
const editionDir = path.join(ROOT, 'docs/editorial/china-marathon-20261202');
const womenReview = read(path.join(editionDir, 'women-ranking.json'));
const originalById = new Map(roster.athletes.map(r => [r.worldAthleticsId, r]));
const reviewedWomen = womenReview.athletes.map((entry, index, list) => {
  const {activityEvidence, ...record} = entry;
  const previous = originalById.get(record.worldAthleticsId);
  assert.ok(!previous || previous.gender === 'women', record.worldAthleticsId);
  assert.ok(record.pbDate <= womenReview.asOf, record.name);
  assert.ok(activityEvidence.some(e => e.discipline === '全程马拉松' && /^\d+:\d{2}:\d{2}$/.test(e.mark)
    && e.date >= womenReview.activityWindowStart && e.date <= womenReview.asOf), record.name + ' full marathon');
  if (index) {
    const prior = list[index - 1];
    const order = sec(prior.personalBest) - sec(record.personalBest) ||
      prior.pbDate.localeCompare(record.pbDate) || prior.worldAthleticsId.localeCompare(record.worldAthleticsId);
    assert.ok(order < 0, record.name + ' PB sort');
  }
  const pbRank = list.findIndex(row => row.personalBest === record.personalBest) + 1;
  const countryEvidence = {code:'CHN', sourceUrl:womenReview.pbSourceUrl, verifiedAt:womenReview.asOf};
  const source = {title:'World Athletics 中国女子全马历史PB榜',url:womenReview.pbSourceUrl};
  const row = {...previous, ...record, gender:'women', countryEvidence,
    activityEvidence, pbRank, displayOrder:index + 1, pbSourceUrl:source.url, sources:[source]};
  const profile = assemble(row, womenReview.asOf);
  if (!previous || previous.personalBest !== record.personalBest) {
    profile.feature.graphicAsOf = womenReview.asOf;
  }
  return profile;
});
assert.equal(reviewedWomen.length, 20);
const ranked = [...athletes.filter(p => p.gender === 'men'), ...reviewedWomen];
assert.equal(new Set(ranked.map(p => p.id)).size, 40);
const rankedIds = new Set(ranked.map(p => p.worldAthleticsId));
const unrankedAthletes = athletes.filter(p => !rankedIds.has(p.worldAthleticsId)).map(({pbRank,rank,displayOrder,rankingType,...p}) => {
  p.feature.retirementReview = womenReview.exclusions[p.worldAthleticsId];
  assert.ok(p.feature.retirementReview, p.name + ' exclusion');
  return p;
});
const allProfiles = [...ranked, ...unrankedAthletes];
const output = {
  version: 1,
  collectionId: 'china-marathon-20261117',
  title: '赛道人物：中国马拉松运动员档案',
  asOf: AS_OF,
  rankingBasis: '世界田联 CHN 归属运动员、认可全程马拉松个人最好成绩（PB），按性别分别升序；每人一项成绩。',
  rankingNotice: '男子资料截至' + chineseDate(AS_OF) + '，女子资料截至' + chineseDate(womenReview.asOf)
    + '。各按世界田联认可的全马个人最好成绩排序。同成绩并列，处于收录边界时以较早跑出该成绩者优先。',
  activityRule: '女子须在' + womenReview.activityWindowStart + '至' + womenReview.asOf
    + '至少完赛一场正式全马。已确认退役者保留人物档案，有明确重返高水平竞技证据者可重新纳入。男子沿用截至'
    + AS_OF + '近24个月正式田径或路跑参赛口径。世界田联 CHN 表示公开竞赛归属。',
  rankingStatus: roster.rankingStatus,
  coverage: {men:20,women:20,total:ranked.length,withArticles:ranked.length,withPhotos:0},
  sources: roster.sources || [],
  athletes: ranked,
  unrankedAthletes,
  rankingDates: {men:AS_OF,women:womenReview.asOf},
};
const reporting = {...read(path.join(editionDir, 'men.json')), ...read(path.join(editionDir, 'women.json'))};
const photography = read(path.join(editionDir, 'photos.json'));
const rosterIds = allProfiles.map(p => p.worldAthleticsId).sort();
assert.deepEqual(Object.keys(reporting).sort(), rosterIds);
assert.deepEqual(Object.keys(photography).sort(), rosterIds);
for (const p of allProfiles) {
  const story = reporting[p.worldAthleticsId];
  const photos = photography[p.worldAthleticsId] || {};
  if (p.worldAthleticsId === '15073011') {
    const verified = oldById.get(p.worldAthleticsId);
    p.name = verified.name;
    p.sources = p.sources.map(source => ({...source, title: source.title.replaceAll('谢运策', p.name)}));
    p.feature.graphicAlt = p.name + '历年全马成绩';
    p.feature.editorialAnswers.whyRead = story.lead;
  }
  assert.ok(story.title && story.lead && story.body && story.sources.length, p.name);
  const updatedAt = story.updatedAt || editionDate;
  const byUrl = new Map(p.sources.map(source => [source.url, source]));
  let nextId = Math.max(...p.sources.map(source => Number(source.id.slice(1)) || 0)) + 1;
  const sourceIds = story.sources.map(({label, url}) => {
    assert.ok(label && /^https?:\/\//.test(url), p.name + ' article source');
    let source = byUrl.get(url);
    if (!source) {
      source = {id: 'S' + nextId++, title: label, url, retrievedAt: updatedAt};
      p.sources.push(source);
      byUrl.set(url, source);
    }
    return source.id;
  });
  const body = story.body.replace(/\[S(\d+)\]/g, (_, n) => {
    assert.ok(sourceIds[n - 1], p.name + ' source ' + n);
    return '[' + sourceIds[n - 1] + ']';
  });
  const paragraphs = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    .flatMap((line, index) => line.startsWith('#') ? [] : [index]);
  assert.ok(paragraphs.length >= 2, p.name);
  const figures = (photos.figures || []).map(photo => ({...photo,
    ...(photos.derivativeNote && photo.sourceUrl === photos.avatarSourceUrl ? {derivativeNote: photos.derivativeNote} : {})}));
  const graphicDate = p.feature.graphicAsOf || AS_OF;
  const pbSourceUrl = p.personalRecords.find(r => r.discipline === '全程马拉松').sourceUrl;
  const chart = {src: p.feature.graphicUrl, alt: p.feature.graphicAlt,
    caption: p.name + '历年全马成绩。条形越短，用时越少。', credit: '数据取自世界田联，成绩图截至' + chineseDate(graphicDate),
    sourceUrl: pbSourceUrl};
  for (const [index, figure] of figures.entries()) {
    const position = Math.floor((index + 1) * paragraphs.length / (figures.length + 2));
    figure.afterBlock ??= paragraphs[position];
    assert.ok(paragraphs.includes(figure.afterBlock), p.name + ' photo placement');
  }
  const free = paragraphs.filter(block => !figures.some(figure => figure.afterBlock === block));
  const chartSlots = free.length ? free : paragraphs;
  chart.afterBlock = chartSlots[Math.floor(chartSlots.length * (figures.length ? 2 / 3 : 1 / 2))];
  figures.push(chart);
  p.article = {title: story.title, lead: story.lead, body, figures, sourceIds,
    photoReports: photos.photoReports || [], version: story.version || 4, updatedAt,
    ...(photos.hideFigureCredits ? {hideFigureCredits: true} : {}),
    characterCount: (body.match(/[\p{Script=Han}]/gu) || []).length};
  p.bio = story.lead;
  p.feature.theme = story.title;
  p.feature.evidenceNote = p.pbRank
    ? '文章按所引资料核读，榜单依据' + chineseDate(p.feature.asOf) + '的世界田联全马成绩快照。'
    : '文章按所引资料核读。人物档案收录已核实的历年比赛成绩。';
  p.avatar = photos.avatar || '';
  p.photoStatus = p.avatar ? 'identified_portrait' : 'awaiting_identifiable_portrait';
  if (p.avatar) {
    const original = photos.figures?.[0];
    const sourceUrl = photos.avatarSourceUrl || (photos.status === 'user-supplied' ? undefined : original?.sourceUrl);
    if (sourceUrl) p.avatarSourceUrl = sourceUrl;
    else delete p.avatarSourceUrl;
    p.photoSourceTitle = photos.avatarCredit || original?.credit;
    assert.ok((sourceUrl || photos.status === 'user-supplied') && p.photoSourceTitle, p.name + ' portrait attribution');
  } else {
    delete p.avatarSourceUrl;
    delete p.photoSourceTitle;
  }
}
output.coverage.withPhotos = ranked.filter(p => p.avatar).length;
output.articleUpdatedAt = allProfiles.reduce((latest, p) => p.article.updatedAt > latest ? p.article.updatedAt : latest, editionDate);
const target=path.join(ROOT,'shared/china-marathon-feature.json');fs.writeFileSync(target,JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({file:path.relative(ROOT,target),profiles:ranked.length,unranked:unrankedAthletes.length,characters:allProfiles.reduce((n,p)=>n+p.article.characterCount,0),rankingStatus:output.rankingStatus}));
module.exports={athletes:ranked,output};
