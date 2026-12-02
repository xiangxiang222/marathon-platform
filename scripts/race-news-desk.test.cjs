const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')

test('the edition desk records actual public calendar coverage and separately attributed news', () => {
  const work = require('../shared/race-news-edition-desk.json')
  assert.ok(work.scope.length >= 451)
  assert.equal(new Set(work.scope.map(row => row.id)).size, work.scope.length)
  assert.ok(work.articles.length > 8)
  assert.ok(work.articles.some(article => article.race.raceId.startsWith('zuiku-')))
  for (const article of work.articles) {
    assert.ok(work.scope.some(row => row.id === article.race.raceId))
    assert.ok(article.body.length >= 40)
    assert.ok(article.sourceRefs.length && article.sourceRefs.every(r => /^https?:\/\//.test(r.url)))
    assert.ok(!/https?:\/\/|^来源[：:]/m.test(article.body))
  }
})

test('both race detail readers show the linked edition, distinct event and publication dates and a route back into the race tab', () => {
  const web = fs.readFileSync(path.join(root, 'web/src/views/News.vue'),'utf8')
  const mini = fs.readFileSync(path.join(root, 'miniprogram/pages/news/detail.wxml'),'utf8')
  assert.match(web, /item\.raceDate/)
  assert.match(web, /tab=race/)
  assert.match(mini, /item\.raceDate/)
  assert.match(mini, /赛事日期/)
})

test('mixed admission rules stay attached to the correct project and edition', () => {
  const articles = require('../shared/race-news-edition-desk.json').articles
  const bengbu = articles.find(row => row.race.raceId === 'caa-1000480094')
  assert.match(bengbu.body, /10公里.{0,20}抽签/)
  assert.match(bengbu.body, /欢乐跑.{0,16}按报名顺序/)
  assert.doesNotMatch(bengbu.title, /按报名顺序录取$/)
  const jinjiang = articles.find(row => row.race.raceId === 'jinjiang')
  assert.match(jinjiang.body, /2019.{0,12}2023.{0,12}2024.{0,12}2025/)
  assert.match(jinjiang.body, /三届.{0,20}直通/)
})

test('a verified postponement preserves the prior calendar date and publishes the revised date', () => {
  const desk = require('../shared/race-news-edition-desk.json')
  const article = desk.articles.find(row => row.race.raceId === 'zuiku-67689')
  assert.ok(article)
  assert.equal(article.race.raceDate, '2026-11-29')
  assert.equal(article.race.revisedRaceDate, '2026-12-13')
  assert.match(article.body, /11月29日.{0,12}12月13日/)
  for (const id of ['closed-sample','account-experiences-v1-history-0','account-experiences-v1-history-1']) {
    assert.match(desk.scope.find(row => row.id === id).status,/排除/)
  }
})

test('race news distinguishes cancelled editions and the rescheduled cold-region start', () => {
  const articles = require('../shared/race-news-edition-desk.json').articles
  const byRace = new Map(articles.map(row => [row.race.raceId, row]))
  for (const id of ['zuiku-71615', 'zuiku-85293']) {
    const article = byRace.get(id)
    assert.match(article.title, /取消/)
    assert.match(article.body, /退款|退回|退还|退费/)
  }
  assert.match(byRace.get('zuiku-58029').title, /暂缓/)
  assert.match(byRace.get('zuiku-16011').body, /2027年3月14日/)
  const coldRace = byRace.get('zuiku-96415')
  assert.match(coldRace.body, /10时50分发枪/)
  assert.match(coldRace.body, /13时50分/)
})

test('2026 Xingyi and Guangzhou youth trail reports keep each start and cutoff with its group', () => {
  const articles = require('../shared/race-news-edition-desk.json').articles
  const xingyi = articles.find(row => row.race.raceId === 'zuiku-33292')
  assert.match(xingyi.body, /50K.{0,20}7时从马岭河/)
  assert.match(xingyi.body, /28K[\s\S]{0,80}8时、9时/)
  const guangzhou = articles.find(row => row.race.raceId === 'zuiku-99229')
  assert.match(guangzhou.body, /8公里[\s\S]{0,65}12时15分关门/)
  const nujiang = articles.find(row => row.race.raceId === 'zuiku-65697')
  assert.match(nujiang.body, /40K和20K均在8时出发/)
})
