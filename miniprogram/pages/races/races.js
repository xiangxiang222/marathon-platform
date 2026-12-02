const { request, ready, clearAuth } = require("../../utils/request");
function accountToken() { return typeof getApp === "function" ? (getApp().globalData || {}).token || "" : ""; }
const { landmarkSrc } = require('../../utils/race-landmarks');

function homeNews(news) {
  return news?.id && news.title ? { title: news.title, date: String(news.date || '').slice(0, 10), url: '/pages/news/detail?type=race&id=' + encodeURIComponent(news.id) } : null;
}

function homeCover(cover, artRoot) {
  if (cover && cover.title) {
    const year = String(cover.edition || '').match(/^\d{4}$/)?.[0] || '';
    let url = '';
    if (cover.kind === 'race' && cover.raceId) url = '/pages/race/race?id=' + encodeURIComponent(cover.raceId);
    if (cover.kind === 'archive' && cover.archiveId) {
      url = '/pages/race-archive/race-archive?id=' + encodeURIComponent(cover.archiveId) + (year ? '&year=' + year : '');
    }
    if (url) {
      const displayTitle = year && cover.title.startsWith(year) ? cover.title.slice(4).replace(/^[年\s·]+/, '') || cover.title : cover.title;
      const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(cover.date || '') ? cover.date.replace(/-/g, '.') : year ? year + ' 届' : '';
      const image = /^[a-z][a-z0-9-]*$/.test(cover.cityKey || '') ? artRoot + cover.cityKey + '.webp' : '';
      const city = String(cover.city || '').replace(/市$/, '');
      const discipline = city && displayTitle.startsWith(city) ? displayTitle.slice(city.length) : '';
      const splitTitle = /^(?:半程)?马拉松(?:赛)?$/.test(discipline);
      return { title: cover.title, displayTitle, compact: displayTitle.length > 9, splitTitle, discipline,
        city, showCity: city && !displayTitle.includes(city), dateLabel, image, url };
    }
  }
  return null;
}

function editionView(data, origin, selectedUrl) {
  const { cover, news, athlete } = data || {};
  const artRoot = origin.replace(/\/$/, '') + '/marathon/images/home-edition/';
  const choices = Array.isArray(data?.covers) ? data.covers : [];
  const covers = choices.flatMap(item => {
    const lead = homeCover(item, artRoot);
    return lead ? [{ ...lead, news: homeNews(item.news) }] : [];
  });
  if (!covers.length) {
    const lead = homeCover(cover, artRoot);
    if (lead) covers.push({ ...lead, news: homeNews(news) });
  }
  const index = Math.max(0, covers.findIndex(item => item.url === selectedUrl));
  return {
    coverIndex: index,
    edition: {
      covers, cover: covers[index] || null, news: covers[index]?.news || (covers.length < 2 ? homeNews(news) : null),
      athlete: athlete?.id && athlete.name && athlete.pb ? { name: athlete.name, pb: athlete.pb, image: artRoot + 'racing-shoe.webp', url: '/pages/news/detail?type=profile&id=' + encodeURIComponent(athlete.id) } : null
    }
  };
}

const PLACES = require("../../utils/regions");

const DESTINATION_PHOTOS = {
  深圳: { file: "shenzhen-harbor.webp", location: "深圳湾公园" },
  上海: { file: "shanghai-harbor.webp", location: "上海 · 黄浦江" }
};

const FINDER_PROJECTS = [
  { value: "", label: "不限项目" }, { value: "full", label: "全程马拉松" },
  { value: "half", label: "半程马拉松" }, { value: "10k", label: "10公里" }
];
const HOME_FILTERS = { kind: "", city: "", month: "", full: false, half: false, ten: false, meet: "", status: "upcoming" };

const KINDS = [
  { short: "全部赛事", kind: "" },
  { short: "路跑", kind: "road" },
  { short: "越野赛", kind: "trail" }
];
const MEETS = [
  { short: "全部形式", meet: "" },
  { short: "线上赛", meet: "online" },
  { short: "线下赛", meet: "offline" }
];

const STATUSES = [
  { label: "全部状态", value: "all" },
  { label: "即将开赛", value: "upcoming" },
  { label: "报名中", value: "open" },
  { label: "待开赛", value: "wait" },
  { label: "比赛中", value: "live" },
  { label: "比赛结束", value: "closed" },
  { label: "报名未录入", value: "unannounced" }
];

function navigationMetrics() {
  let info = {};
  try {
    info = typeof wx.getWindowInfo === "function" ? wx.getWindowInfo() : wx.getSystemInfoSync();
  } catch (err) {
    try {
      info = wx.getSystemInfoSync();
    } catch (fallbackError) {}
  }
  const windowHeight = Number(info.windowHeight) || 700;
  const statusBarHeight = Number(info.statusBarHeight) || 20;
  const windowWidth = Number(info.windowWidth) || 375;
  let capsule = null;
  try {
    capsule = wx.getMenuButtonBoundingClientRect();
  } catch (err) {}
  if (!capsule || !capsule.width || !capsule.height || capsule.top < statusBarHeight) {
    return { statusBarHeight, windowHeight, navHeight: 44, headerRight: 108 };
  }
  return {
    statusBarHeight, windowHeight,
    navHeight: Math.max(44, capsule.height + (capsule.top - statusBarHeight) * 2),
    headerRight: capsule.width + Math.max(0, windowWidth - capsule.right) + 12
  };
}

function todayInfo() {
  const shifted = new Date(Date.now() + 8 * 3600 * 1000);
  const weeks = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return { todayLabel: shifted.getUTCMonth() + 1 + "月" + shifted.getUTCDate() + "日 " + weeks[shifted.getUTCDay()] };
}

function yearBlocks(selected, dates = []) {
  const now = new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear();
  const years = [...new Set([now - 1, now, now + 1, now + 2, ...(selected ? [Number(selected.slice(0, 4))] : []), ...dates.map(value => Number(value.slice(0, 4)))])].filter(year => year > 1900).sort((a, b) => a - b);
  return years.map(year => ({ year, months: Array.from({ length: 12 }, (_, i) => {
    const m = i + 1, value = year + "-" + String(m).padStart(2, "0");
    return { m, value, on: selected === value };
  }) }));
}

Page({
  behaviors: typeof Behavior === "function" ? [require("../../utils/page-appearance")] : [],
  data: {
    q: "",
    finderQ: "",
    finderMonth: "",
    finderMonthLabel: "不限月份",
    finderProject: "",
    finderProjectLabel: "不限项目",
    finderProjects: FINDER_PROJECTS,
    heroSrc: "",
    heroImages: [],
    heroLocation: "",
    navSolid: false,
    heroLoaded: false,
    heroFailed: false,
    searching: false,
    ...HOME_FILTERS,
    filterTags: [],
    statusLabel: "即将开赛",
    sheet: "",
    province: "",
    selectedYear: new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear(),
    years: [],
    months: [],
    availableCities: [],
    availableMonths: [],
    distances: [{ value: "", label: "不限距离" }, { value: "full", label: "马拉松" }, { value: "half", label: "半程马拉松" }, { value: "10k", label: "10公里" }],
    distance: "",
    advancedCount: 0,
    pageFloor: 0,
    panelHeight: 300,
    windowHeight: 700,
    kinds: KINDS,
    meets: MEETS,
    races: [],
    edition: { covers: [], cover: null, news: null, athlete: null },
    coverIndex: 0,
    catalogRaces: [],
    catalogLoading: false,
    catalogLoaded: false,
    catalogError: "",
    total: 0,
    reminders: [],
    loaded: false,
    message: "",
    followBusyId: "",
    planRace: null,
    planStatuses: ["想跑"],
    planStatus: "想跑",
    planStatusIndex: 0,
    planProject: "",
    planError: "",
    planBusy: false,
    planReady: false,
    statusBarHeight: 20,
    navHeight: 44,
    headerRight: 108,
    todayLabel: "",
    cityLabel: "比赛地点",
    monthLabel: "比赛时间",
    provinces: [],
    cities: [],
    yearBlocks: [],
    statusOptions: []
  },
  onLoad() {
    this.setData(navigationMetrics());
    this.selectPhoto();
  },
  selectPhoto(city) {
    const photo = DESTINATION_PHOTOS[city] || DESTINATION_PHOTOS["深圳"];
    const origin = (getApp().globalData.baseUrl || "").replace(/\/$/, "");
    const src = origin + "/marathon/images/destination/" + photo.file;
    if (src !== this.data.heroSrc) this.setData({ heroSrc: src, heroImages: [{ src }], heroLocation: photo.location, heroLoaded: false, heroFailed: false });
  },
  heroReady(e) {
    if (e.currentTarget.dataset.src === this.data.heroSrc) this.setData({ heroLoaded: true, heroFailed: false });
  },
  heroError(e) {
    if (e.currentTarget.dataset.src === this.data.heroSrc) this.setData({ heroLoaded: false, heroFailed: true });
  },
  onPageScroll(e) {
    this._scrollTop = Math.max(0, Number(e.scrollTop) || 0);
    const navSolid = this._scrollTop > (this.data.searching ? 10 : 55);
    if (this.data.navSolid === navSolid) return;
    this.setData({ navSolid });
    if (typeof wx.setNavigationBarColor === "function") wx.setNavigationBarColor({
      frontColor: navSolid ? "#000000" : "#ffffff", backgroundColor: navSolid ? "#ffffff" : "#405979"
    });
  },
  onShow() {
    const appearance = getApp().appearance;
    if (appearance) appearance.syncTabBar();
    this._visible = true;
    this._viewVersion = (this._viewVersion || 0) + 1;
    const token = accountToken();
    if (this._seenToken !== token) {
      this._seenToken = token;
      this.setData({ planRace: null, planBusy: false, races: this.data.races.map(race => ({ ...race, following: false, myStatus: "", myProject: "" })) });
    }
    const state = typeof getApp === "function" && getApp().globalData;
    if (state?.homePlanRaceId) {
      this._resumePlanId = state.homePlanRaceId;
      delete state.homePlanRaceId;
    }
    if (state && state.newsRaceKeyword) {
      const q = state.newsRaceKeyword;
      delete state.newsRaceKeyword;
      clearTimeout(this.searchTimer);
      this._keepScroll = 0;
      this.rememberDirectoryFilters();
      this.setData({ ...HOME_FILTERS, q, finderQ: q, finderMonth: "", finderMonthLabel: "不限月份", finderProject: "", finderProjectLabel: "不限项目", sheet: "", races: [], loaded: false, searching: true });
    }
    this.setData({ followBusyId: "" });
    const today = todayInfo();
    this.setData(today);
    this.paint();
    this.load();
    this.loadCatalog();
    this.loadEdition();
  },
  onHide() { this._visible = false; this.loadSeq = (this.loadSeq || 0) + 1; this._viewVersion = (this._viewVersion || 0) + 1; },
  onUnload() { this.onHide(); this._disposed = true; this._editionSeq = (this._editionSeq || 0) + 1; },
  loadEdition() {
    const seq = this._editionSeq = (this._editionSeq || 0) + 1;
    return request('/home/edition').then(data => {
      if (seq !== this._editionSeq) return;
      const patch = editionView(data, getApp().globalData.baseUrl || '', this.data.edition.cover?.url);
      this.setData(patch);
      this.selectPhoto(patch.edition.cover?.city);
    }).catch(() => { /* The catalogue and race list load independently. */ });
  },
  selectCover(index) {
    const { edition, coverIndex } = this.data;
    const cover = edition.covers[index];
    if (!cover || index === coverIndex) return;
    this.setData({ coverIndex: index, edition: { ...edition, cover, news: cover.news } });
    this.selectPhoto(cover.city);
  },
  pickCoverCity(e) { this.selectCover(Number(e.currentTarget.dataset.index)); },
  onCoverSwipe(e) {
    const { current, currentItemId, source } = e.detail;
    const cover = this.data.edition.covers[current];
    if (cover && source !== 'autoplay' && (!currentItemId || currentItemId === cover.url)) this.selectCover(current);
  },
  coverImageError(e) {
    const { edition, coverIndex } = this.data;
    const { src } = e.currentTarget.dataset;
    if (!src || !edition.covers.some(item => item.image === src && !item.imageFailed)) return;
    const covers = edition.covers.map(item => item.image === src ? { ...item, imageFailed: true } : item);
    this.setData({ edition: { ...edition, covers, cover: covers[coverIndex] } });
  },
  toggleFollow(e) {
    const id = String(e.currentTarget.dataset.id), race = this.data.races.find(item => String(item.id) === id);
    if (!race || this.data.followBusyId) return;
    if (!ready()) {
      wx.setStorageSync("marathon_return_after_login", "/pages/race/race?id=" + encodeURIComponent(id) + "&follow=1");
      wx.switchTab({ url: "/pages/mine/mine" });
      return;
    }
    const token = accountToken(), version = this._viewVersion;
    this.setData({ followBusyId: id, message: "" });
    return request("/me/races/" + encodeURIComponent(id) + "/follow", "PUT", { following: !race.following }).then(() => {
      if (token === accountToken() && version === this._viewVersion && this._visible !== false) this.setData({ races: this.data.races.map(item => String(item.id) === id ? { ...item, following: !race.following } : item) });
    }).catch(err => { if (token === accountToken() && version === this._viewVersion) this.setData({ message: err.message }); })
      .finally(() => { if (token === accountToken() && version === this._viewVersion) this.setData({ followBusyId: "" }); });
  },
  openPlan(e) {
    if (this.data.planBusy) return;
    const id = String(e.currentTarget.dataset.id);
    const race = this.data.races.find(item => String(item.id) === id);
    if (race) this.showPlan(race);
  },
  showPlan(race) {
    const planProject = race.myProject || "";
    const projects = [...new Set([...(race.planProjects || []), planProject].filter(Boolean))];
    const planStatus = race.myStatus || "想跑";
    const planStatuses = [...new Set([...this.data.planStatuses, planStatus])];
    this.setData({
      planRace: { id: race.id, name: race.name, projects, editing: !!race.myStatus },
      planStatus, planStatuses, planStatusIndex: planStatuses.indexOf(planStatus),
      planProject, planError: "", planReady: ready()
    });
  },
  closePlan() {
    if (this.data.planBusy) return;
    if (!ready() && String(wx.getStorageSync("marathon_return_after_login")).startsWith("/pages/races/races?plan=")) {
      wx.removeStorageSync("marathon_return_after_login");
    }
    this.setData({ planRace: null, planError: "" });
  },
  pickPlanProject(e) {
    const project = e.currentTarget.dataset.project;
    if (!this.data.planBusy && this.data.planRace && (!project || this.data.planRace.projects.includes(project))) {
      this.setData({ planProject: project || "", planError: "" });
    }
  },
  changePlanStatus(e) {
    const index = Number(e.detail.value), status = this.data.planStatuses[index];
    if (!this.data.planBusy && status) this.setData({ planStatusIndex: index, planStatus: status, planError: "" });
  },
  loginForHomePlan() {
    if (!this.data.planRace) return;
    const id = encodeURIComponent(this.data.planRace.id);
    wx.setStorageSync("marathon_return_after_login", "/pages/races/races?plan=" + id);
    wx.switchTab({ url: "/pages/mine/mine" });
  },
  savePlan() {
    const { planRace, planBusy, planStatus: status, planProject: project } = this.data;
    if (!planRace || planBusy) return;
    if (!ready()) return this.loginForHomePlan();
    const token = accountToken();
    const current = () => !this._disposed && token === accountToken();
    this.setData({ planBusy: true, planError: "" });
    return request("/me/races/" + encodeURIComponent(planRace.id), "PUT", { status, project })
      .then(saved => {
        if (!current()) return;
        this._planRevision = (this._planRevision || 0) + 1;
        const index = this.data.races.findIndex(item => item.id === planRace.id);
        const patch = { planRace: null };
        if (index >= 0) {
          patch["races[" + index + "].myStatus"] = saved.status || status;
          patch["races[" + index + "].myProject"] = saved.project ?? project;
        }
        this.setData(patch);
        if (this._visible !== false) wx.showToast({ title: "参赛计划已保存", icon: "success" });
      })
      .catch(err => {
        if (!current()) return;
        if (err.status === 401) {
          clearAuth();
          this.setData({ planReady: false, planBusy: false });
        }
        this.setData({ planError: err.message || "保存失败，请重试" });
      })
      .finally(() => { if (current()) this.setData({ planBusy: false }); });
  },
  loadCatalog() {
    if (this.data.catalogLoading) return;
    this.setData({ catalogLoading: true, catalogError: "" });
    return request("/race-catalog")
      .then((data) => {
        const featured = data.featuredIds || ['beijing', 'shanghai', 'xiamen'];
        const available = Array.isArray(data.races) ? data.races : [];
        const catalogRaces = featured.map(id => available.find(race => race.id === id)).filter(Boolean).slice(0, 3).map((race) => {
          const wa = race.worldAthletics || {}, caa = race.caa || {};
          const sameYear = wa.label && caa.label && wa.year && String(wa.year) === String(caa.year);
          return {
            ...race,
            landmarkSrc: landmarkSrc(race.id),
            waLabel: wa.label || "待核实",
            caaLabel: caa.label || "待核实",
            certificationYear: sameYear ? String(wa.year) : "",
            waYear: sameYear ? "" : String(wa.year || ""),
            caaYear: sameYear ? "" : String(caa.year || ""),
            archiveCount: Array.isArray(race.years) ? race.years.length : 0
          };
        });
        this.setData({ catalogRaces, catalogLoaded: true, catalogLoading: false });
      })
      .catch(() => {
        this.setData({ catalogLoaded: true, catalogLoading: false, catalogError: "赛事档案暂时无法加载" });
      });
  },
  onQ(e) { this.setData({ finderQ: e.detail.value || "" }); },
  openFinderMonth() {
    const selectedYear = this.data.finderMonth ? Number(this.data.finderMonth.slice(0, 4)) : new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear();
    this.paint({ sheet: "finderMonth", selectedYear });
  },
  pickFinderMonth(e) {
    const month = e.currentTarget.dataset.value || "";
    const label = month ? Number(month.slice(0, 4)) + "年" + Number(month.slice(5)) + "月" : "不限月份";
    this.setData({ sheet: "", finderMonth: month, finderMonthLabel: label });
  },
  openFinderProject() { this.setData({ sheet: "finderProject" }); },
  pickFinderProject(e) {
    const project = FINDER_PROJECTS.find(item => item.value === e.currentTarget.dataset.value) || FINDER_PROJECTS[0];
    this.setData({ sheet: "", finderProject: project.value, finderProjectLabel: project.label });
  },
  rememberDirectoryFilters() {
    if (this.data.searching) return;
    this._directoryFilters = {};
    for (const key of Object.keys(HOME_FILTERS)) this._directoryFilters[key] = this.data[key];
  },
  submitFinder() {
    this.rememberDirectoryFilters();
    const { finderQ, finderMonth, finderProject } = this.data;
    this._keepScroll = 0;
    this.paint({ ...HOME_FILTERS, q: finderQ.trim(), month: finderMonth, full: finderProject === "full",
      half: finderProject === "half", ten: finderProject === "10k", searching: true,
      pageFloor: 0, loaded: false, message: "", races: [], sheet: "" });
    return this.load();
  },
  resetFinder() {
    this._keepScroll = 0;
    this.paint({ ...(this._directoryFilters || HOME_FILTERS), q: "", finderQ: "", finderMonth: "", finderMonthLabel: "不限月份",
      finderProject: "", finderProjectLabel: "不限项目", searching: false, sheet: "",
      pageFloor: 0, loaded: false, message: "", races: [] });
    this._directoryFilters = null;
    return this.load();
  },
  paint(extra) {
    const next = Object.assign({}, this.data, extra || {});
    const province = next.province, blocks = yearBlocks(next.month, next.availableMonths);
    const cityNames = province ? (PLACES.find(item => item.name === province) || { cities: [] }).cities : next.availableCities.length ? next.availableCities : PLACES.flatMap(item => item.cities);
    const distance = next.full ? "full" : next.half ? "half" : next.ten ? "10k" : "";
    const tags = [
      { key: "kind", category: "类型", label: (KINDS.find(item => item.kind === next.kind && item.kind) || {}).short },
      { key: "city", category: "地点", label: next.city }, { key: "month", category: "时间", label: next.month && Number(next.month.slice(0, 4)) + "年" + Number(next.month.slice(5)) + "月" },
      { key: "distance", category: "距离", label: (next.distances.find(item => item.value === distance && item.value) || {}).label },
      { key: "meet", category: "形式", label: (MEETS.find(item => item.meet === next.meet && item.meet) || {}).short },
      { key: "status", category: "状态", label: next.status !== "upcoming" && (STATUSES.find(item => item.value === next.status) || {}).label }
    ].filter(item => item.label);
    const cities = [{ name: "", label: "全国不限" }, ...(province ? [{ name: province, label: province + (["北京", "天津", "上海", "重庆"].includes(province) ? "全市" : "全省") }] : []), ...cityNames.filter(name => name !== province).map(name => ({ name, label: name }))];
    const patch = Object.assign({}, extra || {}, {
      cityLabel: next.city || "比赛地点", monthLabel: next.month ? Number(next.month.slice(0, 4)) + "年" + Number(next.month.slice(5)) + "月" : "比赛时间",
      statusLabel: (STATUSES.find(item => item.value === next.status) || {}).label || "即将开赛",
      panelHeight: next.sheet === "time" ? 300 : Math.min(360, Math.max(224, Math.ceil(cities.length / 2) * 52 + 28)),
      distance, filterTags: tags, advancedCount: Number(!!next.meet) + Number(!!distance) + Number(next.status !== "upcoming"),
      provinces: [{ name: "", label: "全国", on: !province }, ...PLACES.map(item => ({ name: item.name, label: item.name, on: item.name === province }))],
      cities: cities.map(item => ({ ...item, on: item.name === next.city })), yearBlocks: blocks,
      years: blocks.map(item => ({ year: item.year, on: item.year === next.selectedYear })),
      months: (blocks.find(item => item.year === next.selectedYear) || blocks[0]).months,
      statusOptions: STATUSES.map(item => ({ ...item, on: item.value === next.status }))
    });
    Object.assign(this.data, patch);
    this.setData(patch);
  },
  applyFilter(patch) {
    const top = this._filterScrollTop == null ? this._scrollTop || 0 : this._filterScrollTop;
    this._filterScrollTop = null;
    this._keepScroll = top;
    this.paint({ ...patch, sheet: "", pageFloor: top + this.data.windowHeight });
    return this.load();
  },
  setKind(e) { return this.applyFilter({ kind: e.currentTarget.dataset.kind }); },
  setMeet(e) { return this.applyFilter({ meet: e.currentTarget.dataset.meet || "" }); },
  setDistance(e) {
    const value = e.currentTarget.dataset.value;
    return this.applyFilter({ full: value === "full", half: value === "half", ten: value === "10k" });
  },
  toggleDist(e) {
    const which = e.currentTarget.dataset.which;
    if (!["full", "half"].includes(which)) return;
    return this.setDistance({ currentTarget: { dataset: { value: this.data[which] ? "" : which } } });
  },
  openSheet(e) {
    const name = e.currentTarget.dataset.sheet, sheet = this.data.sheet === name ? "" : name;
    this._filterScrollTop = sheet ? this._scrollTop || 0 : null;
    const extra = { sheet };
    if (name === "city") extra.province = (PLACES.find(item => item.name === this.data.city || item.cities.includes(this.data.city)) || {}).name || "";
    if (name === "time" && this.data.month) extra.selectedYear = Number(this.data.month.slice(0, 4));
    this.paint(extra);
  },
  closeSheet() { this._filterScrollTop = null; this.setData({ sheet: "" }); },
  noop() {},
  pickProvince(e) { this.paint({ province: e.currentTarget.dataset.name || "" }); },
  pickYear(e) { this.paint({ selectedYear: Number(e.currentTarget.dataset.year) }); },
  pickCity(e) { return this.applyFilter({ city: e.currentTarget.dataset.name || "" }); },
  pickMonth(e) { return this.applyFilter({ month: e.currentTarget.dataset.value || "" }); },
  clearMonth() { return this.applyFilter({ month: "" }); },
  pickStatus(e) { return this.applyFilter({ status: e.currentTarget.dataset.value }); },
  clearFilter(e) {
    const key = e.currentTarget.dataset.key;
    if (key === "distance") return this.applyFilter({ full: false, half: false, ten: false });
    if (["kind", "city", "month", "meet", "status"].includes(key)) return this.applyFilter({ [key]: key === "status" ? "upcoming" : "" });
  },
  clearFilters() { return this.applyFilter({ kind: "", city: "", month: "", full: false, half: false, ten: false, meet: "", status: "upcoming" }); },
  load() {
    const token = accountToken();
    const planRevision = this._planRevision;
    const keepScroll = this._keepScroll; this._keepScroll = null;
    const q = (this.data.q || "").trim();
    const seq = (this.loadSeq = (this.loadSeq || 0) + 1);
    const params = ["scope=public"];
    if (this.data.searching) params.push("finder=1");
    if (q) params.push("q=" + encodeURIComponent(q));
    params.push("status=" + (this.data.searching && (q || this.data.month) ? "all" : (this.data.status || "upcoming")));
    if (this.data.kind) params.push("kind=" + encodeURIComponent(this.data.kind));
    if (this.data.meet) params.push("meet=" + encodeURIComponent(this.data.meet));
    if (this.data.city) params.push("city=" + encodeURIComponent(this.data.city));
    if (this.data.month) params.push("month=" + encodeURIComponent(this.data.month));
    if (this.data.distance) params.push("distance=" + this.data.distance);
    request("/reminders?scope=public")
      .then((data) => {
        const reminders = (data.reminders || []).slice(0, 3).map((item) => ({
          ...item,
          key: item.race.id + item.hit.key
        }));
        this.setData({ reminders });
      })
      .catch(() => {});
    return request("/races?" + params.join("&"))
      .then((data) => {
        if (seq !== this.loadSeq || token !== accountToken()) return;
        if (planRevision !== this._planRevision) return this.load();
        const races = (data.races || []).map((race) => {
          const parts = String(race.raceDate || "").split("-");
          const labels = race.distanceLabels || [];
          const kinds = [...(race.kindLabels || [])];
          if (race.kind === "trail" && !kinds.includes("越野")) kinds.unshift("越野");
          const project = labels.length && kinds.length ? labels.join(" / ") + " · " + kinds.join(" / ") : labels.length ? labels.join(" / ") : kinds.join(" / ");
          return {
            id: race.id,
            name: race.name,
            city: race.city,
            deadlineLabel: race.deadlineLabel || "",
            following: !!race.following,
            myStatus: race.myStatus || "",
            myProject: race.myProject || "",
            planProjects: race.planProjects || [],
            displayStatus: race.regStatus || "报名未公布",
            statusMuted: !["报名中", "未开始", "比赛中"].includes(race.regStatus),
            monthText: parts[1] ? Number(parts[1]) + "月" : "待定",
            day: Number(parts[2]) || "",
            yearText: parts[0] || "",
            distanceText: project ? " · " + project : "",
            showWhen: race.deadlineLabel && race.deadlineLabel !== race.regStatus,
            soon: race.open && Number(race.daysLeft) <= 7
          };
        });
        this.paint({ availableCities: Array.isArray(data.cities) ? data.cities : [], availableMonths: Array.isArray(data.months) ? data.months : [] });
        this.setData({
          races,
          planStatuses: data.statuses?.length ? data.statuses : this.data.planStatuses,
          loaded: true,
          message: "",
          total: data.total || 0
        }, () => {
          if (keepScroll != null && seq === this.loadSeq && token === accountToken() && this._visible !== false) wx.pageScrollTo({ scrollTop: keepScroll, duration: 0 });
        });
        if (this._resumePlanId) {
          const race = races.find(item => String(item.id) === this._resumePlanId);
          this._resumePlanId = "";
          if (race) this.showPlan(race);
          else wx.showToast({ title: "当前列表中没有这场赛事", icon: "none" });
        }
      })
      .catch((err) => {
        if (seq !== this.loadSeq || token !== accountToken()) return;
        this.setData({ loaded: true, message: err.message });
      });
  }
});
