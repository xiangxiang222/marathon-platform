const peopleEdition=require('../../shared/runner-workflow-people.json');
const guangzhou=require('../../shared/official-pacers.json').profiles.find(race=>race.officialRaceId==='1000483000');

// Match the original dated notice across all members before applying the assembly sheet.
// A later import or a different roster keeps its publisher's assignments.
function reviewedPacerRosters(dataset) {
  const profiles=Array.isArray(dataset)?dataset:dataset.profiles;
  if(!Array.isArray(profiles))return dataset;
  const revised=profiles.map(race=>{
    if(race.officialRaceId!=='1000452015' || race.raceDate!=='2026-10-18' || race.announcementDate!=='2026-10-10')return race;
    const lookup=peopleEdition.beijing2026;
    const members=(race.pacerGroups||[]).flatMap(group=>(group.members||[]).map(person=>({person,notice:group.targetTime,entry:lookup[person.name+'-'+person.gender]})));
    if(new Set(members.map(({person})=>person.name+'-'+person.gender)).size!==Object.keys(lookup).length || members.length!==Object.keys(lookup).length || members.some(({entry,notice,person})=>!entry || entry.announcedTarget!==notice || (person.assignmentStatus && person.assignmentStatus!=='provisional')))return race;
    const groups=race.pacerGroups.map(group=>{
      const matched=members.filter(({entry})=>entry.target===group.targetTime);
      return {...group,names:matched.map(({person})=>person.name),timingBasis:matched[0].entry.clock,
        members:matched.map(({person,entry})=>({...person,departureZone:entry.zone,publicNoticeTargetTime:entry.announcedTarget,assignmentStatus:'assembled',biographyFacts:[...(person.biographyFacts||[]),...(entry.facts||[])]}))};
    });
    const sources=[...(race.sources||[])];
    for(const source of peopleEdition.pacerSources)if(!sources.some(s=>s.url===source.url))sources.push(source);
    return {...race,pacerGroups:groups,sources,rosterStatus:'assembled',verifiedAt:'2026-12-02',
      bio:'2026北京马拉松集结名单列出80位配速员，分为16个目标组。2:45至5:30组按净计时，6:00组按枪时。'};
  });
  const current=revised.findIndex(race=>race.officialRaceId===guangzhou.officialRaceId);
  if(current<0)revised.push(guangzhou);
  else if(revised[current].announcementDate===guangzhou.announcementDate && !(revised[current].pacerGroups||[]).some(group=>group.members?.length)){
    revised[current]={...revised[current],...guangzhou};
  }
  return Array.isArray(dataset)?revised:{...dataset,profiles:revised};
}
module.exports={peopleEdition,reviewedPacerRosters};
