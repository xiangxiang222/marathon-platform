const{request}=require("../../utils/request"),{parseGuide}=require("../../utils/guide-md"),{safeUrl,categoryName,contentDate,authorLabel}=require("../../utils/content");

function illustratedBlocks(article) {
  const blocks = parseGuide(article.body.replace(/\[S?\d+\]|〔\d+〕/g, ''));
  const origin = getApp().globalData.baseUrl || '';
  for (const figure of article.figures || []) {
    const block = blocks[figure.afterBlock];
    if (!block) continue;
    const src = figure.src.startsWith('/marathon/images/') ? origin + figure.src : figure.src;
    if (!block.figures) block.figures = [];
    block.figures.push({...figure, src});
  }
  return blocks;
}

Page({
  profileListUrl(type) {
    let path = "/pages/news/news?tab=" + type;
    if (type === "athlete" && this._gender) path += "&gender=" + this._gender;
    if (type === "athlete" && this._division) path += "&division=" + this._division;
    return path;
  },
  copyPhotoLink(event) {
    const url = event.currentTarget.dataset.url;
    if (safeUrl(url) || /^http:\/\/[^\s]+$/.test(url)) wx.setClipboardData({data: url});
  },
  previewStoryPhoto(event) {
    const current = event.currentTarget.dataset.src;
    if (current) wx.previewImage({current, urls: [current]});
  },
  behaviors: typeof Behavior === "function" ? [require("../../utils/page-appearance")] : [],data:{item:null,blocks:[],profileArticle:{},profileBlocks:[],showChapters:false,contents:[],saved:!1,actionMessage:"",readingMinutes:1,message:"",ready:!1,isProfile:!1,isAthlete:!1,isRace:!1,isOfficialPacer:!1,isPacerPerson:!1,pacerGroups:[],assignments:[],raceBadges:[],gallery:[],highlights:[],dateLabel:"",authorLabel:"",seasonYear:new Date(Date.now()+8*36e5).getUTCFullYear(),categoryLabel:"",backUrl:"/pages/news/news"},onLoad(a){this._id=a.id||"",this._division=["professional","amateur"].includes(a.division)?a.division:"",this._gender=a.gender==="women"?"women":"",this._type=a.type==="profile"?"profile":a.type==="article"?"article":"race",this._seq=0,this._disposed=!1,this.setData({isProfile:this._type==="profile",isRace:this._type==="race"}),this.load()},onUnload(){this._disposed=!0,this._seq++},load(){const a=++this._seq;this.setData({message:"",ready:!1,item:null});const s=this._type==="race"?"/news/":"/content/"+(this._type==="profile"?"profiles/":"articles/");return request(s+encodeURIComponent(this._id)).then(i=>{if(this._disposed||a!==this._seq)return;const e=i.profile||i.article||i.news,c=i.meta||{};e.avatarLabel=String(e.name||"跑").slice(0,1),e.pacerTarget=e.primaryTargetTime||(e.targetTimes||[])[0]||"官兔";const l=e.article&&e.article.body?e.article:{title:"认识 "+(e.name||""),lead:"",body:e.bio||""},d=(e.assignments||[]).map(t=>({...t,statusLabel:t.status==="provisional"?"入选公示":t.statusLabel||"名单记录",metaLabel:[t.raceDate,t.city,t.distanceLabel].filter(Boolean).join(" · ")})),p=(e.raceBadges||[]).map(t=>({...t,statusLabel:t.status==="provisional"?"入选公示":t.statusLabel||"名单记录"}));this.setData({item:e,isAthlete:e.type==="athlete",profileArticle:l,profileBlocks:illustratedBlocks(l),contents:parseGuide(l.body).filter(t=>t.kind==="h2").map(t=>({i:t.i,text:t.runs.map(r=>r.text).join("")})),readingMinutes:Math.max(1,Math.ceil(l.body.replace(/\s/g,"").length/450)),saved:this.savedIds().includes(e.id),seasonYear:e.seasonYear||c.seasonYear||new Date(Date.now()+8*36e5).getUTCFullYear(),isOfficialPacer:e.profileKind==="official_pacer_race",isPacerPerson:e.profileKind==="official_pacer_person",pacerGroups:(e.pacerGroups||[]).map(t=>({...t,namesText:(t.names||[]).join("、")})),assignments:d,raceBadges:p,gallery:(e.gallery||[]).filter(t=>safeUrl(t.url)),ready:!0,blocks:parseGuide(e.body),dateLabel:contentDate(e.publishedAt),authorLabel:authorLabel(e),categoryLabel:categoryName(e.category),highlights:e.careerHighlights||e.highlights||[],backUrl:this._type==="race"?"/pages/news/news?tab=race":this._type==="profile"?this.profileListUrl(e.type||"athlete"):e.clubId?"/pages/news/news?club="+e.clubId:"/pages/news/news"}),wx.setNavigationBarTitle({title:e.name||e.title||"跑圈资讯"})}).catch(i=>{!this._disposed&&a===this._seq&&this.setData({message:"请稍后重试，或返回资讯列表浏览其他内容。",ready:!0})})},savedIds(){try{const a=wx.getStorageSync("marathon-athlete-saved");return Array.isArray(a)?a:[]}catch{return[]}},toggleSaved(){try{const a=new Set(this.savedIds()),s=this.data.item.id;a.has(s)?a.delete(s):a.add(s),wx.setStorageSync("marathon-athlete-saved",Array.from(a)),this.setData({saved:a.has(s),actionMessage:a.has(s)?"已保存在本设备":"已取消收藏"})}catch{this.setData({actionMessage:"本设备暂时无法保存收藏"})}},goChapter(a){wx.pageScrollTo({selector:"#chapter-"+a.currentTarget.dataset.index,duration:250})},toggleChapters(){this.setData({showChapters:!this.data.showChapters})},imageError(){this.setData({"item.imageFailed":!0})},previewPhoto(a){const s=a.currentTarget.dataset.url;safeUrl(s)&&wx.previewImage({current:s,urls:this.data.gallery.map(i=>i.url)})},onShareAppMessage(){return{title:this.data.item&&((this.data.item.feature||this.data.profileArticle.editorial)?this.data.profileArticle.title:this.data.item.name||this.data.item.title)||"跑圈资讯",path:"/pages/news/detail?type="+this._type+"&id="+encodeURIComponent(this._id)}}});
