// Apply the user's device-local preference to each mounted page, including the back stack.
module.exports = Behavior({
  lifetimes: {
    attached() {
      const appearance = getApp().appearance;
      this._unsubscribeAppearance = appearance.subscribe(reading => this.setData({reading}));
    },
    detached() { if (this._unsubscribeAppearance) this._unsubscribeAppearance(); }
  }
});
