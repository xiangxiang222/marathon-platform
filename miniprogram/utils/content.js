function safeUrl(e){return/^https:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(String(e||""))}function categoryName(e){return{industry:"业界观察",club:"跑团来稿",stories:"跑者故事"}[e]||"跑圈资讯"}function contentDate(e){if(!e)return"";const a=Date.parse(e);return Number.isFinite(a)?new Date(a+8*36e5).toISOString().slice(0,10):""}function authorLabel(e){return e.rights==="digest"?"跑圈编辑部":e.category==="club"&&e.rights==="original"&&(e.authorName||e.author||e.clubName||e.source)||""}function articleImage(row) {
  const url = row.coverUrl || '';
  if (/\.(?:s?html?)(?:[?#]|$)/i.test(url)) return '';
  if (url === row.sourceUrl && !/\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(url)) return '';
  return url;
}
function decorate(e,a,i,raceId){
  const t = e.assignments || [];
  const selected = raceId && t.find(item => String(item.raceId) === String(raceId) || item.raceProfileId === raceId);
  const s = raceId ? selected && selected.raceName : t[0] && t[0].raceName;
  const target = (raceId ? selected && selected.targetTime : e.primaryTargetTime || (e.targetTimes || [])[0]) || '';
  const targetUnit = target.split(':').length === 3 ? '时:分:秒' : '时:分';
return{...e,articleImage:articleImage(e),authorLabel:authorLabel(e),raceBadges:(e.raceBadges||[]).map(n=>({...n,statusLabel:n.status==="provisional"?"入选公示":n.statusLabel||"名单记录"})),verifiedPacerRacesLabel:(e.verifiedPacerRaceNames||[]).join("、"),avatarLabel:String(e.name||"兔").slice(0,1),number: e.divisionRank ? String(e.divisionRank).padStart(2, "0") : e.editorialOrigin === "manual" && !e.seasonRank && !e.rank ? "—" : String(e.pbRank || e.seasonRank || e.rank || ((i || 1) - 1) * 20 + a + 1).padStart(2, "0"),
  divisionPbDate: e.divisionRank ? String(e.divisionRanking?.date || "").slice(0, 4) : "",dateLabel:contentDate(e.publishedAt),categoryLabel:categoryName(e.category),pacerRaceLabel:s?s+(!raceId&&t.length>1?" 等 "+(e.raceCount||t.length)+" 场赛事":""):e.role||"查看赛事配速任务",pacerTarget:target||"查看任务",pacerTargetLabel:target?targetUnit+" · 完赛目标":"配速任务"}}module.exports={safeUrl,categoryName,decorate,contentDate,authorLabel};
