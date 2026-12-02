const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '../miniprogram')
const {createAppearance} = require('../miniprogram/utils/appearance')
function fixture(seed) {
  const storage = new Map(seed), bars = []
  let system = 'light', themeListener
  const wx = {
    getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),
    getAppBaseInfo:()=>({theme:system}),onThemeChange:fn=>{themeListener=fn},
    setTabBarStyle:opts=>bars.push(opts)
  }
  const appearance = createAppearance(wx)
  appearance.start()
  return {wx,appearance,storage,bars,system(value){system=value;themeListener({theme:value})}}
}
test('native settings follow live system changes, respect manual choices and survive relaunch',()=>{
  const {appearance,system,storage}=fixture()
  assert.equal(appearance.current().theme,'system')
  system('dark')
  assert.equal(appearance.current().dark,true)
  appearance.change({theme:'light',fontSize:'xxlarge'})
  system('dark')
  assert.equal(appearance.current().dark,false)
  const reopened=fixture(storage).appearance
  assert.equal(reopened.current().fontSize,'xxlarge')
  assert.equal(reopened.current().theme,'light')
  appearance.change({theme:'system'})
  assert.equal(appearance.current().dark,true)
})
test('visible pages receive the new appearance and detached pages stop receiving updates',()=>{
  const {appearance}=fixture(),seen=[]
  const off=appearance.subscribe(view=>seen.push(view.fontSize))
  appearance.change({fontSize:'xlarge'})
  off()
  appearance.change({fontSize:'large'})
  assert.deepEqual(seen,['standard','xlarge'])
})
test('a full device store still applies the choice for the current session',()=>{
  const {wx,appearance}=fixture()
  wx.setStorageSync=()=>{throw new Error('storage full')}
  let notice
  wx.showToast=message=>{notice=message.title}
  appearance.change({theme:'dark'})
  assert.equal(appearance.current().dark,true)
  assert.ok(notice)
})
test('every native route binds page metadata and the shared appearance class',()=>{
  const config=require('../miniprogram/app.json')
  const routes=[...config.pages,...config.subPackages.flatMap(s=>s.pages.map(p=>s.root+'/'+p))]
  for (const route of routes){
    const view=fs.readFileSync(path.join(root,route+'.wxml'),'utf8')
    assert.match(view,/^<page-meta\b/,route)
    assert.ok(view.includes("reading.rootFont || '15px'"),route)
    assert.match(view,/appearanceClass/,route)
    assert.match(fs.readFileSync(path.join(root,route+'.js'),'utf8'),/page-appearance/,route)
  }
})
test('each supported size sets both the root type scale and the article preview size', () => {
  const {appearance} = fixture()
  for (const [fontSize, pixels] of Object.entries({small:14, standard:15, medium:16, large:18, xlarge:21, xxlarge:24})) {
    appearance.change({fontSize})
    const view = appearance.current()
    assert.equal(view.rootFont, pixels + 'px')
    assert.equal(view.appearanceClass.includes('appearance-enlarged'), pixels > 16)
    assert.ok(view.pageStyle.includes('--font-body:' + pixels + 'px;'))
  }
})

test('tab items use packaged, contrasting icons for either appearance', () => {
  const {appearance, wx} = fixture()
  const items = []
  wx.setTabBarItem = options => items.push(options)
  for (const theme of ['dark', 'light']) {
    items.length = 0
    appearance.change({theme})
    assert.deepEqual(items.map(item => item.index), [0, 1, 2, 3])
    for (const item of items) {
      for (const asset of [item.iconPath, item.selectedIconPath]) {
        assert.equal(asset.endsWith('-night.png'), theme === 'dark')
        assert.ok(fs.existsSync(path.join(root, asset)), asset)
      }
    }
  }
})

test('new installs and legacy standard preferences share the 15px default', () => {
  for (const stored of [undefined, {theme:'dark',fontSize:'standard'}, {fontSize:'retired'}]) {
    const {appearance}=fixture([['tongpao_appearance_v1',stored]])
    assert.equal(appearance.current().rootFont, '15px')
    assert.equal(appearance.current().sizeLabel, '默认')
  }
  const {appearance,storage}=fixture()
  appearance.change({fontSize:'small'})
  assert.equal(fixture(storage).appearance.current().rootFont,'14px')
})

test('font slider exposes every size and opens on the current choice', () => {
  const {appearance}=fixture()
  const vm=require('node:vm')
  const source=fs.readFileSync(path.join(root,'pages/settings/appearance.js'),'utf8')
  const template=fs.readFileSync(path.join(root,'pages/settings/appearance.wxml'),'utf8')
  assert.match(template,/max="{{sizes.length - 1}}"/)
  let page
  vm.runInNewContext(source,{
    require:()=>require('../miniprogram/utils/appearance'),getApp:()=>({appearance}),
    wx:{setNavigationBarTitle(){}},Page:definition=>{page=definition}
  })
  page.setData=patch=>Object.assign(page.data,patch)
  page.onLoad({panel:'font'})
  assert.equal(page.data.sliderIndex,1)
  for(const [index,id] of ['small','standard','medium','large','xlarge','xxlarge'].entries()){
    page.slideSize({detail:{value:index}})
    assert.equal(appearance.current().fontSize,id)
    assert.equal(page.data.sizes[index].id,id)
  }
})
