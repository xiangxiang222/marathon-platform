const STORAGE_KEY = "tongpao_appearance_v1";
const MODES = { system: "跟随系统", light: "日间模式", dark: "夜间模式" };
const SIZES = {
  small: { label: "小号", px: 14 },
  standard: { label: "默认", px: 15 },
  medium: { label: "中号", px: 16 },
  large: { label: "大号", px: 18 },
  xlarge: { label: "特大", px: 21 },
  xxlarge: { label: "超大", px: 24 }
};
const TAB_ICONS = ["races", "clubs", "sport", "mine"];

function normalize(raw) {
  const item = raw && typeof raw === "object" ? raw : {};
  return {
    theme: Object.prototype.hasOwnProperty.call(MODES, item.theme) ? item.theme : "system",
    fontSize: Object.prototype.hasOwnProperty.call(SIZES, item.fontSize) ? item.fontSize : "standard"
  };
}

function createAppearance(wx) {
  let prefs = normalize();
  let system = "light";
  let started = false;
  const listeners = new Set();

  function current() {
    const dark = (prefs.theme === "system" ? system : prefs.theme) === "dark";
    const size = SIZES[prefs.fontSize];
    const delta = size.px - 16;
    const body = size.px + "px";
    return {
      ...prefs, dark,
      themeLabel: MODES[prefs.theme],
      sizeLabel: size.label,
      appearanceClass: (dark ? "appearance-dark" : "appearance-light") + (delta > 0 ? " appearance-enlarged" : ""),
      pageStyle: "background-color:" + (dark ? "#16141b" : "#f6f5f8") + ";--font-delta:" + delta
        + "px;--font-row:" + (15 + delta) + "px;--font-body:" + body + ";",
      rootFont: body,
      navBg: dark ? "#211e27" : "#ffffff",
      navInk: dark ? "#ffffff" : "#000000"
    };
  }

  // The native tab bar is only available while a tab page is visible.
  function syncTabBar() {
    const view = current();
    if (wx.setTabBarStyle) wx.setTabBarStyle({
      color: view.dark ? "#c1b9ca" : "#534d5d",
      selectedColor: view.dark ? "#d9c1ff" : "#593c91",
      backgroundColor: view.navBg,
      borderStyle: view.dark ? "black" : "white",
      fail() {}
    });
    if (wx.setTabBarItem) TAB_ICONS.forEach((name, index) => {
      const suffix = view.dark ? "-night.png" : ".png";
      wx.setTabBarItem({ index, iconPath: "images/" + name + suffix, selectedIconPath: "images/" + name + "-on" + suffix, fail() {} });
    });
  }

  function publish(refreshBar) {
    const view = current();
    for (const fn of listeners) fn(view);
    if (refreshBar) syncTabBar();
  }

  function start() {
    if (started) return;
    started = true;
    try { prefs = normalize(wx.getStorageSync(STORAGE_KEY)); } catch {}
    try {
      const info = wx.getAppBaseInfo ? wx.getAppBaseInfo() : wx.getSystemInfoSync();
      system = info.theme === "dark" ? "dark" : "light";
    } catch {}
    if (wx.onThemeChange) wx.onThemeChange(({theme}) => {
      system = theme === "dark" ? "dark" : "light";
      if (prefs.theme === "system") publish(true);
    });
  }

  return {
    start, current, syncTabBar,
    subscribe(fn) {
      listeners.add(fn);
      fn(current());
      return () => listeners.delete(fn);
    },
    change(patch) {
      const next = normalize({...prefs, ...patch});
      const refreshBar = next.theme !== prefs.theme;
      try {
        wx.setStorageSync(STORAGE_KEY, next);
      } catch {
        wx.showToast({ title: "本次已生效，设备空间不足或暂时无法保存", icon: "none" });
      }
      prefs = next;
      publish(refreshBar);
    }
  };
}
module.exports = { createAppearance, MODES, SIZES };
