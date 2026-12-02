const { MODES, SIZES } = require("../../utils/appearance");

Page({
  behaviors: typeof Behavior === "function" ? [require("../../utils/page-appearance")] : [],
  data: {
    panel: "font",
    sizes: Object.entries(SIZES).map(([id, size]) => ({ id, label: size.label })),
    themes: Object.entries(MODES).map(([id, label]) => ({ id, label })),
    sliderIndex: Object.keys(SIZES).indexOf("standard")
  },
  onLoad(query) {
    const panel = query.panel === "theme" ? "theme" : "font";
    const { fontSize } = getApp().appearance.current();
    this.setData({ panel, sliderIndex: this.data.sizes.findIndex(size => size.id === fontSize) });
    wx.setNavigationBarTitle({ title: panel === "theme" ? "夜间模式" : "字号设置" });
  },
  chooseTheme(event) {
    getApp().appearance.change({ theme: event.currentTarget.dataset.id });
  },
  selectSize(event) {
    this.setSize(Number(event.currentTarget.dataset.index));
  },
  slideSize(event) {
    this.setSize(Number(event.detail.value));
  },
  setSize(index) {
    const item = this.data.sizes[index];
    if (!item || index === this.data.sliderIndex) return;
    getApp().appearance.change({ fontSize: item.id });
    this.setData({ sliderIndex: index });
  }
});
