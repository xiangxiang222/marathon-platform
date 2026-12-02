const crypto = require('node:crypto');

const unique = values => [...new Set(values.filter(Boolean))];
const clockSeconds = value => /^\d:[0-5]\d(?::[0-5]\d)?$/.test(value || '') ? value.split(':').reduce((a,n)=>a*60+Number(n),0)*(value.split(':').length===2?60:1) : 0;
function normalizeGender(value) { return ['女','women','female','F'].includes(value) ? 'women' : ['男','men','male','M'].includes(value) ? 'men' : ''; }
function normalizeClock(value) {
  const text=String(value||'').trim().replace(/：/g,':');
  if(/^\d:[0-5]\d:[0-5]\d$/.test(text))return text;
  const m=text.match(/^([1-9])\s*小时\s*(\d{1,2})\s*分(?:钟)?\s*(\d{1,2})\s*秒$/);
  if(m&&Number(m[2])<60&&Number(m[3])<60)return `${m[1]}:${m[2].padStart(2,'0')}:${m[3].padStart(2,'0')}`;
  return '';
}
function paceFor(target) { const seconds=clockSeconds(target); if(!seconds)return ''; const pace=Math.round(seconds/42.195);return Math.floor(pace/60)+':'+String(pace%60).padStart(2,'0'); }
function assignmentStatus(value){return ({assembled:'集结名单',provisional:'入选公示',published:'已入选',confirmed:'已入选',completed:'已担任',cancelled:'已取消'})[value]||'已入选';}
function describeAssignment(name, assignment) {
  const { raceName, targetTime, status } = assignment;
  const group = targetTime ? targetTime + '完赛组' : '配速组';
  if (status === 'cancelled') return name + '原定参加' + raceName + group + '，该配速任务已取消。';
  if (status === 'completed') return name + '担任' + raceName + group + '官方配速员。';
  if (status === 'provisional') return name + '列入' + raceName + group + '的配速员公示名单。';
  if (status === 'assembled') return name + '列在' + raceName + group + '的赛前集结名单中。';
  return name + '入选' + raceName + group + '的配速员名单。';
}

function buildPacerArticle(person, { asOf } = {}) {
  const [first, ...otherAssignments] = person.assignments;
  const updatedAt = asOf || person.verifiedAt;
  if (!first) return {title: person.name, lead: person.bio || '', body: person.bio || '', version: 3, updatedAt};
  const lead = describeAssignment(person.name, first);
  const paragraphs = [];
  if (first.status === 'cancelled') {
    paragraphs.push([first.raceDate, lead].filter(Boolean).join('，'));
  } else {
    const raceDay = [first.raceDate, first.raceName].filter(Boolean).join('，');
    const departure = first.departureZone ? '，从' + first.departureZone + '区出发' : '';
    paragraphs.push(raceDay + '。本组目标为' + first.targetTime + departure + '。');
    if (first.timingBasis === '枪时') paragraphs.push('本组采用枪时。计时从发令枪响开始，等候通过起点的时间也计入目标。');
    if (['净时', '净计时'].includes(first.timingBasis)) paragraphs.push('本组采用' + first.timingBasis + '。计时从跑者通过起点计时毯开始。');
    if (first.pace) paragraphs.push('按42.195公里计算，全程平均每公里约' + first.pace + '。');
    if (first.publicNoticeTargetTime && first.publicNoticeTargetTime !== first.targetTime)
      paragraphs.push(person.name + '最初公示在' + first.publicNoticeTargetTime + '组，赛前集结时调整到' + first.targetTime + '组。');
  }
  for (const assignment of otherAssignments) {
    paragraphs.push([assignment.raceDate, describeAssignment(person.name, assignment)].filter(Boolean).join('，'));
  }
  if (person.personalBest) paragraphs.push('名单列出的全马个人最佳为' + person.personalBest + '。');
  for (const fact of person.biographyFacts || []) {
    if (fact.verified === true && fact.sourceUrl && fact.body) paragraphs.push(fact.body);
  }
  return {title: person.name + '的配速任务', lead, body: paragraphs.join('\n\n'), version: 3, updatedAt};
}
function sourceFor(race) { return (race.sources||[]).find(s=>/官网官兔|公示|名单/.test(s.title||'')&&!/认证/.test(s.title||''))?.url || race.sources?.[0]?.url || ''; }
function personId(race,member) {
  // A name alone cannot establish that two rosters refer to the same person.
  // A publisher-supplied person key may explicitly join their assignments.
  const key=member.verifiedIdentityKey || `${race.officialRaceId||race.id}\n${normalizeGender(member.gender)}\n${member.name}`;
  return 'official-pacer-person-'+crypto.createHash('sha256').update(key).digest('hex').slice(0,20);
}
function toPacerPeople(dataset) {
  const races=Array.isArray(dataset)?dataset:dataset.profiles||[];
  const people=new Map();
  for(const race of races) {
    if(race.profileKind!=='official_pacer_race'||race.raceGrade!=='A')continue;
    for(const group of race.pacerGroups||[]) {
      const members=group.members?.length?group.members:(group.names||[]).map(name=>({name}));
      for(const member of members) {
        if(!member.name||!/^[\p{L}· .'-]{2,80}$/u.test(member.name))continue;
        const id=personId(race,member),sourceUrl=member.sourceUrl||sourceFor(race),gender=normalizeGender(member.gender);
        const status=member.assignmentStatus&&['completed','confirmed','published','provisional','assembled','cancelled'].includes(member.assignmentStatus)?member.assignmentStatus:race.rosterStatus==='provisional'||race.bio?.includes('初步公示')?'provisional':'published';
        const assignment={raceId:race.officialRaceId||race.id,raceProfileId:race.id,raceName:race.name,raceDate:race.raceDate,edition:race.edition,city:race.city,raceGrade:'A',targetTime:group.targetTime,label:group.label,pace:group.pace||paceFor(group.targetTime),status,statusLabel:assignmentStatus(status),sourceUrl,announcementDate:race.announcementDate||'',personalBest:normalizeClock(member.personalBest),timingBasis:group.timingBasis||'',departureZone:member.departureZone||'',publicNoticeTargetTime:member.publicNoticeTargetTime||''};
        let person=people.get(id);
        if(!person){person={id,type:'pacer',profileKind:'official_pacer_person',name:member.name,gender,seasonYear:race.seasonYear||race.edition,role:'A类赛事官方配速员',avatar:member.avatar||'',avatarSourceUrl:member.avatarSourceUrl||'',photoStatus:member.avatar?'verified_person_photo':'awaiting_verified_person_photo',personalBest:normalizeClock(member.personalBest),personalBestSource:member.personalBest?'赛事组委会公示':'',assignments:[],biographyFacts:(member.biographyFacts||[]).filter(s=>s.verified===true&&s.sourceUrl),gallery:(member.gallery||[]).filter(photo=>photo.personName===member.name),sources:[],verificationStatus:'verified_official_roster',verifiedAt:race.verifiedAt||dataset.asOf||'',identityStatus:member.verifiedIdentityKey?'source_linked_person':'identified_within_official_roster'};people.set(id,person);}
        if(!person.assignments.some(a=>a.raceId===assignment.raceId&&a.targetTime===assignment.targetTime))person.assignments.push(assignment);
        for(const history of member.previousAssignments||[]){
          if(history.identityVerified!==true||!history.sourceUrl||!history.raceId||!history.raceName||history.raceGrade!=='A'||!['completed','confirmed','published','provisional'].includes(history.status))continue;
          if(!person.assignments.some(a=>a.raceId===history.raceId&&a.targetTime===history.targetTime))person.assignments.push({...history,statusLabel:assignmentStatus(history.status),pace:history.pace||paceFor(history.targetTime)});
        }
        for(const s of race.sources||[])if(s.url&&!person.sources.some(p=>p.url===s.url))person.sources.push(s);
      }
    }
  }
  const profiles=[...people.values()];
  for(const p of profiles) {
    p.assignments.sort((a,b)=>String(b.raceDate||'').localeCompare(String(a.raceDate||'')));
    p.targetTimes=unique(p.assignments.map(a=>a.targetTime));p.primaryTargetTime=p.targetTimes[0]||'';
    p.raceCount=unique(p.assignments.map(a=>a.raceId)).length;
    p.city=p.assignments[0]?.city||'';p.raceName=p.assignments[0]?.raceName||'';
    const first = p.assignments[0];
    p.bio = describeAssignment(p.name, first);
    p.biographySections=[{title:'配速员介绍',body:p.bio,sourceUrl:first.sourceUrl},{title:'赛事配速任务',body:p.assignments.map(a=>[a.raceDate,describeAssignment(p.name,a)].filter(Boolean).join('，')).join('\n\n'),sourceUrl:first.sourceUrl}];
    if(p.personalBest)p.biographySections.push({title:'公开成绩记录',body:`赛事组委会在配速员名单中将${p.name}的全马PB列为${p.personalBest}。这项成绩来自官兔资格公示，原公告没有给出对应比赛的日期和地点；个人成绩详情以成绩证书或比赛官方记录为准。`,sourceUrl:first.sourceUrl});
    p.verificationNote=p.identityStatus==='identified_within_official_roster'?'已核实该姓名与当届官方配速任务；跨赛事的同名人物须进一步核实身份。':'';
    p.raceBadges=p.assignments.map(a=>({raceId:a.raceId,raceName:a.raceName,label:a.raceName,status:a.status,statusLabel:assignmentStatus(a.status)})).filter((a,i,all)=>all.findIndex(b=>b.raceId===a.raceId)===i);
    p.verifiedPacerRaceNames=unique(p.assignments.filter(a=>a.status==='completed').map(a=>a.raceName));
    p.completedPacerRaceCount=p.verifiedPacerRaceNames.length;
    p.article=buildPacerArticle(p,{asOf:p.verifiedAt||dataset.asOf});
  }
  profiles.sort((a,b)=>{const x=clockSeconds(a.primaryTargetTime),y=clockSeconds(b.primaryTargetTime);return x-y||a.assignments[0].raceDate.localeCompare(b.assignments[0].raceDate)||a.name.localeCompare(b.name,'zh');});
  const {profiles:ignored,...meta}=Array.isArray(dataset)?{}:dataset;
  return {...meta,version:3,classification:'person',rankingBasis:'按赛事名单中的姓名收录配速员，分别记录当届任务与已完成的配速经历。',rankingNotice:'按赛事和目标时间查找配速员。赛前公示、集结名单和已完成的任务分别标注；名单提供个人最好成绩时一并展示。',coverage:{...(meta.coverage||{}),people:profiles.length,withPersonalBest:profiles.filter(p=>p.personalBest).length,withAnnouncementPhotos:meta.coverage?.withPhotos||0,withPhotos:profiles.filter(p=>p.avatar).length,withPersonPhotos:profiles.filter(p=>p.avatar).length,sourceRaces:unique(profiles.flatMap(p=>p.assignments.map(a=>a.raceId))).length},profiles};
}
module.exports={toPacerPeople,normalizeClock,paceFor,personId,buildPacerArticle};
