<template>
  <main class="event-shell" :class="[themeClass, { 'beijing-edition': isBeijing }]" :style="themeStyle">
    <header v-if="race" class="journal-cover" :class="{compact:tab!=='overview', 'has-photo':hasHeroPhoto, vignette:hasLandmark}">
      <router-link class="journal-back" :to="directoryTo" aria-label="返回赛事档案目录">‹　赛事档案</router-link>
      <div class="jacket-copy">
        <p class="masthead">{{ race.id?.toUpperCase() }}　/　MARATHON</p>
        <h1>{{ race.name }}</h1><p class="jacket-subtitle">{{ race.tagline }}</p>
        <div class="jacket-labels"><button v-for="item in certifications" :key="item.title" @click="openReader(item)">{{ item.title }} ↗</button></div>
      </div>
      <figure class="jacket-art">
        <img v-if="heroUrl" class="hero-photo" :key="heroUrl" :src="heroUrl" :alt="hasHeroPhoto ? archive?.hero?.alt || race.name : (artDirection.caption || race.city+'地标原创插画')" @error="heroImageError">
        <span v-else class="hero-city">{{ race.city }}</span>
        <figcaption v-if="heroUrl">{{ hasHeroPhoto ? archive?.hero?.mediaRights?.attribution : (artDirection.caption || '原创城市插画') }}</figcaption>
      </figure>
    </header>
    <div v-if="loading" class="archive-state">正在加载赛事档案…</div>
    <div v-else-if="error" class="archive-state" role="alert">{{ error }} <button type="button" @click="load">重新加载</button></div>
    <template v-else-if="race && archive">
      <nav ref="categoryNav" class="main-tabs" aria-label="赛事栏目"><button v-for="item in tabs" :key="item.id" type="button" :aria-selected="tab===item.id" @click="setTab(item.id)">{{ item.label }}</button></nav>
      <div ref="categoryContent" class="page-content">
        <router-link v-if="fromRace" class="return-link" :to="'/races/'+fromRace.id">‹ 返回 {{ fromRace.name }} 报名信息</router-link>
        <nav v-if="tab==='overview'" class="reader-index" aria-label="跑者阅读入口">
          <button @click="openLatest('entry')"><span>想报名</span>资格与费用 <i>↗</i></button>
          <button @click="openLatest('route')"><span>已中签</span>分段路书 <i>↗</i></button>
          <button @click="setTab('results')"><span>跑完了</span>历届成绩 <i>↗</i></button>
        </nav>
        <BeijingRaceOverview v-if="isBeijingOverview" :archive="archive" :editions="editions" :expanded="historyExpanded" :sources="sources"
          @toggle-history="historyExpanded=!historyExpanded" @navigate="openBeijingCategory" @read="openReader" />
        <template v-else-if="tab==='overview'">
          <section class="opening-spread">
            <div>
              <p class="folio">{{ latest?.year }} · {{ race.city }}</p>
              <h2>{{ archive.highlights?.[0]?.title || race.tagline }}</h2>
              <p class="opening-prose">{{ archive.highlights?.[0]?.body || archive.intro || race.summary }}</p>
              <button v-if="archive.highlights?.[0]" class="source-action" @click="openReader(archive.highlights[0])">专题与出处 ↗</button>
            </div>
            <div class="opening-numbers">
              <button v-if="foundingYear" @click="openReader({title:'创办年份',body:foundingYear+' 年',sourceIds:archive.profile.foundingYearSourceIds})"><small>创办年份</small><strong>{{ foundingYear }}<em>年</em></strong></button>
              <button v-if="fullEvent?.distanceKm" @click="openReader({title:latest.year+' 年全马距离',body:fullEvent.distanceKm+' 公里',sourceIds:fullEvent.sourceIds})"><small>全程马拉松</small><strong>{{ fullEvent.distanceKm }}<em>km</em></strong></button>
              <button v-if="fullEvent?.plannedParticipants" @click="openReader({title:latest.year+' 年全马计划规模',body:fullEvent.plannedParticipants+' 人',sourceIds:fullEvent.sourceIds})"><small>{{ latest.year }} 全马计划名额</small><strong>{{ Number(fullEvent.plannedParticipants).toLocaleString('zh-CN') }}<em>人</em></strong></button>
            </div>
          </section>
          <section v-if="scaleKnown>=2" class="scale-plot">
            <h3>全马计划名额</h3><p>单位为人，按届次规程公布的全程马拉松规模绘制。</p>
            <button v-for="row in scalePlot" :key="row.year" :disabled="!row.value" @click="openReader({title:row.year+' 年全马计划名额',body:row.value+' 人',sourceIds:row.sourceIds})">
              <span>{{ row.year }}</span><i><i v-if="row.value" :style="{width:row.percent+'%'}"></i></i><b>{{ row.value ? row.value.toLocaleString('zh-CN') : '未收录' }}</b>
            </button>
          </section>
          <div class="story-rows">
            <button v-for="item in (archive.highlights||[]).slice(1,3)" :key="item.title" class="story-row" @click="openReader(item)"><span><h3>{{ item.title }} ↗</h3><p>{{ item.body }}</p></span></button>
          </div>
          <section v-if="history.length" class="section history-section"><h3 class="minor-heading">赛事足迹</h3>
            <ol class="archive-history"><li v-for="item in visibleHistory" :key="item.title"><time>{{ item.date || item.year }}</time><div><h4><button class="history-open" @click="openReader(item)">{{ item.title }} ↗</button></h4><p>{{ item.body }}</p></div></li></ol>
            <button v-if="history.length>5" class="tiny-link" :aria-expanded="historyExpanded" @click="historyExpanded=!historyExpanded">{{ historyExpanded?'收起历史':'展开其余 '+(history.length-5)+' 个节点' }}</button>
          </section>
        </template>
        <section v-if="tab==='entry'" class="archive-entry">
          <div class="entry-heading">
            <div>
              <h2>参赛安排</h2>
              <p v-if="currentEntry" class="entry-context">
                <span>{{ currentEntry.editionName || entryYear + ' 年赛事' }}</span>
                <span v-if="currentEntry.status" class="entry-status">{{ statusLabel(currentEntry.status) }}</span>
              </p>
            </div>
            <label v-if="years.length" class="entry-year">
              <span>届次</span>
              <select v-model="entryYear" class="select-year" aria-label="选择参赛年份">
                <option v-for="year in years" :key="year" :value="year">{{ year }} 年</option>
              </select>
            </label>
          </div>
          <nav v-if="currentEntry" class="entry-switch" aria-label="参赛资料">
            <button v-for="item in entryTypes" :key="item.id" type="button" :aria-pressed="entryType===item.id" @click="entryType=item.id">{{ item.label }}</button>
          </nav>
          <template v-if="currentEntry && entryType==='registration'">
            <section v-if="qualification.length" class="qualification">
              <p class="folio">{{ entryYear }} · 报名前核对</p><h3>谁可以报名</h3>
              <dl><div v-for="fact in qualification" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div></dl>
              <button class="source-action" @click="openReader({title:entryYear+' 年参赛条件',sourceIds:qualIds})">查阅当届依据 ↗</button>
            </section>
            <section v-if="entryPaths.length" class="entry-paths"><h3>如何取得名额</h3>
              <dl><div v-for="path in entryPaths" :key="path.label"><dt>{{ path.label }}</dt><dd>{{ path.value }}</dd></div></dl>
            </section>
            <section v-if="entryOverview.length || (!entryLottery.length && !hasEntryRules && !entrySteps.length)" class="entry-card entry-summary">
              <h3 class="minor-heading">{{ entryYear }} 报名规模</h3>
              <dl v-if="entryOverview.length" class="entry-overview">
                <div v-for="item in entryOverview" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div>
              </dl>
              <p v-else-if="!entryLottery.length && !hasEntryRules" class="entry-hint">本届报名资料尚未收录。</p>
            </section>
            <section v-if="entrySteps.length" class="entry-steps">
              <h3>{{ entryYear }} 参赛日程</h3>
              <ol><li v-for="step in entrySteps" :key="step.label"><span>{{ step.label }}</span><strong>{{ step.value }}</strong></li></ol>
            </section>
            <section v-if="entryLottery.length" class="entry-card">
              <h3 class="minor-heading">报名与中签数据</h3>
              <dl class="entry-overview">
                <div v-for="item in entryLottery" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div>
              </dl>
            </section>
            <details v-if="hasEntryRules" :key="entryYear" class="entry-card entry-disclosure">
              <summary>报名规则与数据说明</summary>
              <section v-if="currentEntry.events?.length" class="entry-projects">
                <h3 class="minor-heading">参赛项目</h3>
                <div v-for="(project,index) in currentEntry.events" :key="index" class="entry-project">
                  <div>
                    <h4>{{ project.project || project.name || '项目名称未收录' }}</h4>
                    <p v-if="project.distanceKm || project.distance">{{ project.distanceKm ? project.distanceKm + ' km' : project.distance }}</p>
                  </div>
                  <div v-if="project.plannedParticipants || project.planned || project.fee">
                    <p v-if="project.plannedParticipants || project.planned">{{ project.plannedParticipants ? '计划 ' + project.plannedParticipants + ' 人' : project.planned }}</p>
                    <p v-if="project.fee">{{ project.fee }}</p>
                  </div>
                </div>
              </section>
              <p v-if="currentEntry.registration?.lotteryNote" class="entry-note">{{ currentEntry.registration.lotteryNote }}</p>
              <p v-if="currentEntry.registration?.note" class="entry-note">{{ currentEntry.registration.note }}</p>
              <p v-for="(note,index) in entryNotes" :key="index" class="entry-note">{{ note }}</p>
            </details>
            <ArchiveLottery v-if="lotteryHistory.length" :editions="editions" @read="openReader" />
            <details v-if="entrySources.length" :key="'sources-' + entryYear" class="entry-card entry-disclosure">
              <summary>{{ entryYear }} 年报名与抽签来源</summary>
              <a v-for="source in entrySources" :key="source.id" :href="source.safeUrl" class="official-resource" target="_blank" rel="noopener noreferrer">{{ source.title }} ↗</a>
            </details>
          </template>
          <template v-else-if="currentEntry">
            <p v-if="guideGroups.length" class="entry-hint">{{ currentEntry.date ? '比赛日 ' + currentEntry.date + ' · ' : '' }}所列时间均为北京时间。</p>
            <section v-for="group in guideGroups" :key="group.title" class="entry-card">
              <h3 class="minor-heading">{{ group.title }}</h3>
              <dl class="entry-details">
                <div v-for="item in group.fields" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div>
              </dl>
            </section>
            <section v-if="currentEntry.logistics?.tips?.length" class="entry-card">
              <h3 class="minor-heading">参赛提醒</h3>
              <article v-for="(tip,index) in currentEntry.logistics.tips" :key="index" class="entry-tip">
                <p class="entry-hint">{{ tip.kind==='official' ? '官方要求' : '编辑建议' }}</p>
                <h4>{{ tip.title }}</h4>
                <p class="entry-note">{{ tip.body }}</p>
              </article>
            </section>
            <div v-if="guideLinks.length" class="section entry-card">
              <h3 class="minor-heading">{{ entryYear }} 年指南来源</h3>
              <a v-for="link in guideLinks" :key="link.url" :href="link.url" class="official-resource" target="_blank" rel="noopener noreferrer">{{ link.title }} ↗</a>
            </div>
            <div v-if="!guideGroups.length && !currentEntry.logistics?.tips?.length && !guideLinks.length" class="empty"><h3>参赛指南暂未录入</h3></div>
          </template>
          <div v-else class="empty"><h3>参赛资料暂未录入</h3></div>
        </section>
        <template v-if="tab==='route'">
          <div class="section-head annual-heading">
            <h2>赛道</h2>
            <select v-model="routeYear" class="select-year" aria-label="选择赛道年份">
              <option v-for="year in years" :key="year" :value="year">{{ year }} 年</option>
            </select>
          </div>
          <template v-if="routeEdition">
            <section v-if="routeEdition.route?.roadbook?.length" class="route-book">
              <p class="folio">{{ routeYear }} · {{ routeEdition.route.project || '全程马拉松' }}</p><h3>分段路书</h3>
              <button v-if="focusStage" class="focus-jump" @click="scrollStage(focusStage.index)"><small>赛前先看这段</small><strong>{{ focusStage.title }}</strong><span>↓</span></button>
              <article :id="'course-stage-'+i" v-for="(stage,i) in routeEdition.route.roadbook" :key="stage.title+stage.location" :class="{focus:stage.focus && stage.analysis}">
                <span class="stage-label">{{ stage.focus && stage.analysis ? '留力路段' : '赛段 '+(i+1) }}</span><div>
                  <h4>{{ stage.title }}</h4><small v-if="stage.location!==stage.fact && stage.location!==stage.title">{{ stage.location }}</small>
                  <p v-if="stage.fact"><b>路线资料</b> {{ stage.fact }}</p><p v-if="stage.analysis"><b>路书分析</b> {{ stage.analysis }}</p>
                  <button v-if="stage.sourceIds?.length" class="source-action" @click="openReader({title:stage.title,body:stage.fact,editionYear:routeYear,sourceIds:stage.sourceIds})">{{ routeYear }} 年出处 ↗</button>
                </div>
              </article>
            </section>
            <section v-if="routeRevision" class="route-revision" aria-labelledby="route-revision-title">
              <h3 id="route-revision-title">官方路段变更对照</h3>
              <div class="revision-columns">
                <article><h4>{{ routeRevision.previousYear }} 年赛道</h4><p>{{ routeRevision.before }}</p></article>
                <article><h4>{{ routeYear }} 年赛道</h4><p>{{ routeRevision.after }}</p></article>
              </div>
              <button type="button" class="source-action" @click="openReader({title:'官方路段变更依据',editionYear:routeYear,sourceIds:routeRevision.sourceIds})">查看 {{ routeYear }} 届改线依据 ↗</button>
            </section>
            <details v-if="routeSupport.length" class="route-support" :key="routeYear+'-support'"><summary>起终点交通与沿途补给</summary><dl><div v-for="item in routeSupport" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div></dl>
              <a v-for="link in evidenceLinks(routeEdition,'guide',[routeEdition.logistics?.transport,routeEdition.logistics?.raceDay])" :key="link.url" :href="link.url" target="_blank" rel="noopener noreferrer" class="source-action">{{ link.title }} ↗</a>
            </details>
            <section class="section source-panel">
              <h3 class="minor-heading">{{ routeYear }} 年赛道图</h3>
              <div v-if="routeImages.length" class="photo-group route-photo-group">
                <button v-for="(img,index) in routeImages" :key="img.url" class="gallery-picture" type="button" @click="openImage(img,routeYear+' 年赛道图',routeImages,index)">
                  <img class="course-image" :src="img.url" :alt="img.caption || routeYear+' 年赛道图'" referrerpolicy="no-referrer" loading="lazy" @error="hidePhoto(img.url)" />
                  <span v-if="img.caption || img.mediaRights?.attribution">{{ img.caption }} {{ img.mediaRights?.attribution }}</span>
                </button>
              </div>
              <template v-if="!routeImages.length">
                <button v-if="routeEdition.route?.mapUrl?.includes('-course.png')" class="editor-map" @click="openImage({url:routeEdition.route.mapUrl,caption:'编辑绘制 · 非等比例'},routeYear+' 年路线示意')">
                  <img :src="routeEdition.route.mapUrl" :alt="routeYear+' 年编辑路线示意图'" loading="lazy"><span>编辑绘制 · 点按放大</span>
                </button>
                <div v-if="otherMapYears.length" class="alternate-years">
                  <span>其他届赛道图</span>
                  <button v-for="year in otherMapYears" :key="year" type="button" @click="routeYear=year">{{ year }} 年</button>
                </div>
              </template>
              <a v-for="link in routeLinks" :key="link.url" class="source-action" :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title }} ↗</a>
            </section>
            <section v-if="routeEdition.route?.summary" class="entry-card archive-road-reading">
              <h3 class="minor-heading">沿途道路</h3>
              <p class="archive-prose road-order">{{ routeEdition.route.summary }}</p>
              <p v-if="routeEdition.route.summaryNote" class="entry-hint">{{ routeEdition.route.summaryNote }}</p>
            </section>
            <details v-if="routeNotes.length" :key="routeYear" class="entry-card entry-disclosure archive-road-reading">
              <summary>本届路线补充</summary>
              <p v-for="note in routeNotes" :key="note" class="entry-note">{{ note }}</p>
            </details>
          </template>
          <div v-else class="empty"><h3>赛道资料暂未录入</h3></div>
        </template>
        <template v-if="tab==='results'">
          <ArchiveResultChart :editions="editions" @read="openReader" />
          <section v-if="archive.records?.length" class="section archive-records">
            <h3 class="minor-heading">赛会纪录档案</h3>
            <article v-for="(record,index) in archive.records || []" :key="index" class="archive-record">
              <div><span class="record-crown" aria-hidden="true"></span><small>{{ record.category }}</small><h4>{{ record.group }}<span v-if="record.project"> · {{ record.project }}</span></h4><p>{{ record.athlete }}</p></div>
              <strong>{{ record.time }}</strong>
              <div class="edition-caption">
                {{ record.achievedAt || record.editionId }} · {{ record.timing || '计时口径待核实' }}<br v-if="record.verifiedThroughEditionId || record.verifiedAt" />
                <template v-if="record.verifiedThroughEditionId">核验截至 {{ String(record.verifiedThroughEditionId).replace(/^.*-(\d{4})$/, '$1 届') }}</template>
                <template v-if="record.verifiedAt"> · 核验 {{ record.verifiedAt }}</template>
                <details v-if="factSources(record).length"><summary>纪录出处</summary><a v-for="source in factSources(record)" :key="source.id" :href="source.safeUrl" class="official-resource" target="_blank" rel="noopener noreferrer">{{ source.title }} ↗</a></details>
              </div>
            </article>

          </section>
          <div class="section-head annual-heading">
            <h2>本届成绩与完赛</h2>
            <select v-model="resultsYear" class="select-year" aria-label="选择成绩年份">
              <option v-for="year in years" :key="year" :value="year">{{ year }} 年</option>
            </select>
          </div>
          <template v-if="resultEdition">
            <div v-if="!resultEdition.results?.length" class="empty result-status"><h3>{{ resultEdition.coverage?.upcoming ? '本届尚未开赛' : resultLinks.length ? '可通过下方链接查询本届成绩' : '本届成绩暂未录入' }}</h3></div>
            <section v-if="resultLinks.length" class="section source-panel">
              <h3 class="minor-heading">{{ resultsYear }} 年成绩公示与来源</h3>
              <a v-for="link in resultLinks" :key="link.url" :href="link.url" class="official-resource source-card" target="_blank" rel="noopener noreferrer"><span>{{ link.title }}</span><span>↗</span></a>
            </section>
            <div v-if="featuredResults.length" class="champion-grid">
              <article v-for="(result,index) in featuredResults" :key="index" class="champion"><small>{{ result.group }}</small><div class="time">{{ result.time }}</div><div class="name">{{ result.athlete }}</div><div class="timing">{{ result.timing || '计时口径待核实' }}</div></article>
            </div>
            <div v-for="(result,index) in remainingResults" :key="index" class="result-row"><div><h3>{{ result.group }}</h3><span>{{ result.athlete }} · {{ result.timing || '计时口径待核实' }}</span></div><b>{{ result.time }}</b></div>
            <section class="annual-section"><h3 class="minor-heading">参赛与完赛</h3><div class="facts"><div v-for="fact in facts(resultEdition.participation,participationFields)" :key="fact.label" class="fact"><span>{{ fact.label }}</span><span>{{ fact.value }}</span></div></div><p v-if="resultEdition.participation?.note" class="callout">{{ resultEdition.participation.note }}</p></section>
          </template>
          <div v-else class="empty"><h3>成绩暂未录入</h3></div>

        </template>
        <template v-if="tab==='gallery'">
          <div class="section-head annual-heading">
            <h2>赛事图鉴</h2>
            <select v-model="galleryYear" class="select-year" aria-label="选择图鉴年份">
              <option value="">全部年份</option>
              <option v-for="year in years" :key="year" :value="year">{{ year }} 年</option>
            </select>
          </div>
          <div class="subnav gallery-filters" role="group" aria-label="图鉴分类">
            <button v-for="item in visibleGalleryTypes" :key="item.id" type="button" :aria-pressed="gallery===item.id" @click="gallery=item.id">{{ item.label }}</button>
          </div>
          <template v-if="gallery!=='albums'">
            <article v-for="group in galleryEntries" :key="group.year" class="collection-year">
              <div class="collection-head"><b>{{ group.year }}</b><span>{{ gallery }}</span></div>
              <div v-for="(item,index) in group.items" :key="index" class="collection-copy">
                <h3 v-if="item.gear.name">{{ item.gear.name }}</h3>
                <div v-if="item.images.length" class="photo-group">
                  <button v-for="(img,imageIndex) in item.images" :key="img.url" class="gallery-picture" type="button" @click="openImage(img,item.gear.name,item.images,imageIndex)"><img :src="img.url" :alt="img.caption || item.gear.name" referrerpolicy="no-referrer" loading="lazy" @error="hidePhoto(img.url)" /><span v-if="img.caption || img.mediaRights?.attribution">{{ img.caption }} {{ img.mediaRights?.attribution }}</span></button>
                </div>
                <p v-if="item.gear.description">{{ item.gear.description }}</p>
                <button v-if="item.gear.sourceIds?.length" class="source-action" @click="openReader({...item.gear,title:item.gear.name,body:item.gear.description,editionYear:group.year})">查看展品出处 ↗</button>
                <div v-if="item.gear.items?.length" class="pills"><span v-for="piece in item.gear.items" :key="piece">{{ piece }}</span></div>
              </div>
              <a v-for="link in group.links" :key="link.url" :href="link.url" target="_blank" rel="noopener noreferrer" class="source-action exhibit-link">{{ link.title }} ↗</a>
            </article>
            <div v-if="!galleryEntries.length" class="empty"><h3>{{ galleryYear ? galleryYear+' 年' : '' }}{{ gallery }}资料待补充</h3></div>
          </template>
          <template v-else>
            <div v-if="albums.length" class="album-layout"><button v-for="album in albums" :key="album.id" class="album-card" type="button" @click="openAlbum(album)"><img v-if="album.media?.[0]?.url" :src="album.media[0].url" :alt="album.title" /><div><strong>{{ album.year }} · {{ album.title }}</strong><span>{{ album.media?.length || 0 }} 张照片</span></div></button></div>
            <div v-else class="empty"><h3>年度相册暂未录入</h3></div>
          </template>
        </template>
        <template v-if="tab==='updates'">
          <div class="section-head"><h2>{{ race.shortName || race.name }}动态</h2><select v-model="storyYear" class="select-year" aria-label="选择动态年份"><option value="">全部年份</option><option v-for="year in updateYears" :key="year" :value="year">{{ year }} 年</option></select></div>
          <div class="subnav"><button v-for="item in updateChannels" :key="item.id" :aria-pressed="updatesType===item.id" @click="updatesType=item.id">{{ item.label }}</button></div>
          <button v-if="currentNews.length" class="lead-news" @click="openReader(currentNews[0])">
            <figure><img v-if="currentNews[0].images?.[0]?.url || heroUrl" :src="currentNews[0].images?.[0]?.url || heroUrl" :alt="currentNews[0].images?.length ? currentNews[0].title : race.city+'原创插画'"><figcaption>{{ currentNews[0].images?.length?'报道配图':hasHeroPhoto?'赛事封面':'原创城市插画' }}</figcaption></figure>
            <div><small>{{ currentNews[0].editionYear ? currentNews[0].editionYear+' 届 · ' : '' }}{{ currentNews[0].publishedAt || '' }} {{ currentNews[0].tag || '赛事报道' }}</small>
              <h3>{{ currentNews[0].title }}</h3><p>{{ currentNews[0].summary || currentNews[0].body }}</p><span>阅读全文 ↗</span></div>
          </button>
          <button v-for="item in currentNews.slice(1)" :key="item.title" class="news-row" @click="openReader(item)"><span class="news-date">{{ item.publishedAt || item.editionYear }}</span><span><small>{{ item.tag }}</small><h3>{{ item.title }}</h3><p>{{ item.summary }}</p></span><span>↗</span></button>
          <div v-if="!currentNews.length" class="empty"><h3>本栏暂无已收录内容</h3></div>
        </template>
      </div>
      <footer><strong>{{ race.name }} · 赛事档案</strong><span>资料更新 {{ archive.updatedAt || '整理中' }} · {{ race.city }}</span></footer>
      <dialog ref="reader" @click.self="closeReader" @keydown.left.prevent="changeImage(-1)" @keydown.right.prevent="changeImage(1)"><button class="dialog-close" type="button" aria-label="关闭" @click="closeReader">×</button><div v-if="reading" class="dialog-content"><p class="eyebrow">{{ (reading.editionYear || reading.applicableYears?.join('、')) ? (reading.editionYear || reading.applicableYears?.join('、'))+' 届 · ' : '' }}{{ reading.tag || '赛事档案' }}</p><h2>{{ reading.title }}</h2><img v-if="reading.image" :src="reading.image" :alt="reading.caption || reading.title" referrerpolicy="no-referrer" /><p style="white-space:pre-line">{{ reading.body || reading.summary }}</p><div v-if="reading.sourceIds?.length" class="section"><p class="eyebrow">资料出处</p><a v-for="source in factSources(reading)" :key="source.id" :href="source.safeUrl" class="official-resource" target="_blank" rel="noopener noreferrer">{{ source.publisher }} · {{ source.title }} {{ source.publishedAt || source.applicableYears?.join('、') }} ↗</a></div><a v-if="reading.image" class="source-action" :href="reading.image" target="_blank" rel="noopener noreferrer">查看原尺寸图片 ↗</a><p v-if="reading.caption" class="muted">{{ reading.caption }}</p><p v-if="reading.credit" class="muted">{{ reading.credit }}</p><div v-if="imageSet.length>1" class="image-controls"><button type="button" @click="changeImage(-1)">上一张</button><span>{{ imageIndex+1 }} / {{ imageSet.length }}</span><button type="button" @click="changeImage(1)">下一张</button></div><div v-if="(reading.media || reading.images)?.length" class="reader-grid"><button v-for="(m,i) in reading.media || reading.images" :key="i" type="button" @click="openImage(m,reading.title,reading.media || reading.images,i)"><img :src="m.url" :alt="m.caption||reading.title" /></button></div></div></dialog>
    </template>
  </main>
</template>
<script setup>
import {computed,nextTick,onBeforeUnmount,ref,watch} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import BeijingRaceOverview from '../components/BeijingRaceOverview.vue';
import {api} from '../api';
import {archiveUpdates} from '../../../miniprogram/pages/race-archive/updates.js';
import {landmarkUrl} from '../race-landmarks';
import ArchiveLottery from '../components/ArchiveLottery.vue';
import ArchiveResultChart from '../components/ArchiveResultChart.vue';
const route=useRoute(),router=useRouter(),race=ref(null),archive=ref(null),related=ref([]),loading=ref(true),error=ref(''),heroFailed=ref(false),reader=ref(null),reading=ref(null);
const imageSet=ref([]),imageIndex=ref(0),historyExpanded=ref(false);
const categoryNav=ref(null),categoryContent=ref(null);
const tabs=[{id:'overview',label:'概况'},{id:'entry',label:'参赛'},{id:'route',label:'赛道'},{id:'results',label:'成绩'},{id:'gallery',label:'图鉴'},{id:'updates',label:'动态'}];
const entryTypes=[{id:'registration',label:'报名与中签'},{id:'guide',label:'参赛指南'}],galleryTypes=[{id:'参赛服',label:'参赛服',mark:'01'},{id:'奖牌',label:'奖牌',mark:'02'},{id:'参赛包',label:'参赛包',mark:'03'},{id:'完赛包',label:'完赛包',mark:'04'},{id:'albums',label:'官方图集',mark:'05'}];
const legacy={registration:'entry',logistics:'entry',participation:'results',gear:'gallery',stories:'updates'};
const normalized=value=>tabs.some(t=>t.id===value)?value:legacy[value]||'overview';
const tab=ref(normalized(route.query.tab)),gallery=ref(galleryTypes.some(g=>g.id===route.query.category)?String(route.query.category):'参赛服'),entryType=ref(route.query.tab==='logistics'||route.query.section==='guide'?'guide':'registration'),updatesType=ref(updateTypeFromQuery()),entryYear=ref(''),routeYear=ref(''),resultsYear=ref(''),galleryYear=ref(''),storyYear=ref('');let sequence=0;
const editions=computed(()=>[...(archive.value?.editions||[])].sort((a,b)=>Number(b.year)-Number(a.year))),years=computed(()=>editions.value.map(e=>String(e.year))),latest=computed(()=>editions.value[0]);
const isBeijing=computed(()=>race.value?.id==='beijing');
const isBeijingOverview=computed(()=>isBeijing.value && tab.value==='overview');
const themeClass=computed(()=>`theme-${race.value?.id||'default'}`);
const artDirection=computed(()=>archive.value?.artDirection||{});
const themeStyle=computed(()=>{
  const theme=artDirection.value;
  return {'--theme-accent':theme.accent||'#A81733','--theme-secondary':theme.secondary||'#3C8A8A','--theme-paper':theme.paper||'#FFF'};
});
const foundingYear=computed(()=>archive.value?.profile?.foundingYear || '');
const history=computed(()=>archive.value?.history || []),visibleHistory=computed(()=>historyExpanded.value?history.value:history.value.slice(0,5));
const entryNotes=computed(()=>{
  const profile=archive.value?.profile;
  if(!profile?.entryNotes || !factSources({sourceIds:profile.entrySourceIds}).some(source=>source.applicableYears?.map(String).includes(String(entryYear.value)))) return [];
  return [].concat(profile.entryNotes);
});
const sources=computed(()=>[...new Map([...(race.value?.sources||[]),...(archive.value?.sources||[])].map(s=>[s.id,s])).values()].map(source=>({...source,safeUrl:safeSourceUrl(source.url)})));
const selected=y=>editions.value.find(e=>String(e.year)===y),currentEntry=computed(()=>selected(entryYear.value)),routeEdition=computed(()=>selected(routeYear.value)),resultEdition=computed(()=>selected(resultsYear.value));
const featuredResults=computed(()=>{
  const rows=resultEdition.value?.results||[];
  return ['男子','女子'].map(group=>rows.find(row=>new RegExp('^(?:(?:全程)?马拉松|全马)?(?:公开组)?'+group+'(?:公开组)?冠军$').test(row.group))).filter(Boolean);
});
const fullProject=e=>e?.events?.find(p=>Number(p.distanceKm)===42.195 && /^(马拉松|全程马拉松|全马)$/.test(p.project));
const fullEvent=computed(()=>fullProject(latest.value));
const scalePlot=computed(()=>{
  const rows=[...editions.value].reverse().map(e=>{
    const event=fullProject(e);
    return {year:e.year,value:Number(event?.plannedParticipants)||0,sourceIds:event?.sourceIds||[]};
  });
  const max=Math.max(1,...rows.map(r=>r.value));
  return rows.map(r=>({...r,percent:r.value/max*100}));
});
const scaleKnown=computed(()=>scalePlot.value.filter(r=>r.value).length);
const qualificationsFields=[['qualification','参赛资格'],['fee','报名费用'],['timeLimit','关门时间']];
const qualification=computed(()=>facts({...currentEntry.value?.registration,timeLimit:currentEntry.value?.logistics?.raceDay?.timeLimit},qualificationsFields));
const entryPaths=computed(()=>facts(currentEntry.value?.registration,[['method','常规报名'],['direct','直通条件'],['directQuota','直通名额与条件'],['waitlist','候补安排']]));
const qualIds=computed(()=>[...(currentEntry.value?.registration?.sourceIds||[]),...(currentEntry.value?.logistics?.raceDay?.sourceIds||[])]);
const certifications=computed(()=>[['世界田联',race.value?.worldAthletics],['中国田协',race.value?.caa]].filter(([,cert])=>cert?.label).map(([name,cert])=>({title:name+' '+certification(cert),sourceIds:cert.sourceIds,editionYear:cert.year})));
const remainingResults=computed(()=>(resultEdition.value?.results||[]).filter(row=>!featuredResults.value.includes(row)));
const illustrationFailed=ref(false);
const hasHeroPhoto=computed(()=>Boolean(!heroFailed.value&&archive.value?.hero?.imageUrl));
const heroUrl=computed(()=>{
  if (hasHeroPhoto.value) return archive.value.hero.imageUrl;
  if (illustrationFailed.value) return landmarkUrl(race.value?.id);
  const local=artDirection.value.coverUrl;
  if (local?.startsWith('/marathon/images/')) return local;
  if (isBeijing.value) return import.meta.env.BASE_URL+'images/race-archive-art/beijing-cover.svg';
  if (race.value?.id==='wuxi') return import.meta.env.BASE_URL+'images/race-archive-art/covers/wuxi.svg';
  return landmarkUrl(race.value?.id);
});
const hasLandmark=computed(()=>Boolean(heroUrl.value?.includes('/race-landmarks/')));
function heroImageError(){if(hasHeroPhoto.value)heroFailed.value=true;else illustrationFailed.value=true;}
const directoryTo=computed(()=>({path:'/race-catalog',query:Object.fromEntries(['q','wa','caa'].filter(k=>route.query[k]).map(k=>[k,route.query[k]]))})),fromRace=computed(()=>related.value.find(r=>String(r.id)===String(route.query.fromRaceId||'')));
const routeNotes=computed(()=>{
  const details=routeEdition.value?.route;
  const groupNote=archive.value?.routeGroups?.find(group=>group.years?.map(String).includes(routeYear.value))?.note;
  return [...new Set([!details?.summary&&details?.summaryNote,details?.changes,...(details?.analysis||[]),groupNote].filter(Boolean))];
});
const entryOverviewFields=[['plannedQuota','计划名额']];
const entryLotteryFields=[['applicants','报名人数'],['eligibleApplicants','有效报名'],['lotteryPool','抽签池人数'],['drawQuota','抽签名额'],['lotteryRate','公布中签率'],['directQuota','直通名额']];
const participationFields=[['planned','计划规模'],['starters','实际起跑'],['finishers','完赛人数'],['finishRate','完赛率']];
const facts=(obj,fields)=>fields.filter(([key])=>obj?.[key]).map(([key,label])=>({label,value:obj[key]}));
const entrySteps=computed(()=>{
  const edition=currentEntry.value;
  if(!edition) return [];
  const reg=edition.registration||{};
  return [['报名开始',reg.opens],['报名截止',reg.closes],['抽签公布',reg.drawDate],['缴费安排',reg.payment],['领物',edition.logistics?.collection?.time],['比赛日',edition.date],['分枪起跑',edition.logistics?.raceDay?.startTime]].filter(([,value])=>value).map(([label,value])=>({label,value}));
});
const entryLottery=computed(()=>facts(currentEntry.value?.registration,entryLotteryFields));
const entryOverview=computed(()=>{
  const entry=currentEntry.value,registration=entry?.registration;
  const overview=facts({...registration,date:entry?.date,plannedQuota:registration?.plannedQuota||entry?.participation?.planned},entryOverviewFields);
  if(!overview.length && !entryLottery.value.length && registration?.direct) {
    overview.push({label:'已公布安排',value:registration.direct});
  }
  return overview;
});
const hasEntryRules=computed(()=>Boolean(currentEntry.value?.events?.length||
  currentEntry.value?.registration?.lotteryNote||currentEntry.value?.registration?.note||entryNotes.value.length));
const lotteryHistory=computed(()=>editions.value.filter(edition=>String(edition.year)!==entryYear.value)
  .filter(edition=>facts(edition.registration,entryLotteryFields).length));
const entrySources=computed(()=>factSources(currentEntry.value?.registration || {}));
const guideGroups=computed(()=>[{title:'领物安排',fields:facts(currentEntry.value?.logistics?.collection,[['time','领物时间'],['place','领物地点'],['requirements','领取要求']])},{title:'交通与离场',fields:facts(currentEntry.value?.logistics?.transport,[['expo','领物交通'],['start','前往起点'],['finish','终点离场']])},{title:'比赛日服务',fields:facts(currentEntry.value?.logistics?.raceDay,[['startTime','发枪与分区'],['timeLimit','关门安排'],['bagDrop','存取包'],['aidStations','补给与饮水'],['toilets','卫生间'],['medical','医疗服务']])}].filter(x=>x.fields.length));
function officialResources(edition,category){
  return (edition?.officialResources || []).filter(item=>category && item.category===category)
    .flatMap(item=>{const url=safeSourceUrl(item.url);return url?[{...item,url}]:[];});
}
function imageList(items,fallback,mediaRights){
  const images=(items || []).filter(item=>item.url);
  return fallback && !images.some(item=>item.url===fallback)?[{url:fallback,mediaRights},...images]:images;
}
function evidenceLinks(edition, category, facts) {
  const urls = new Map(officialResources(edition, category).map(link => [link.url, link]));
  for (const fact of facts.filter(Boolean)) for (const source of factSources(fact)) {
    if (source.applicableYears?.map(String).includes(String(edition?.year)) && !urls.has(source.safeUrl)) urls.set(source.safeUrl,{url:source.safeUrl,title:source.title});
  }
  return [...urls.values()];
}
const guideLinks=computed(()=>evidenceLinks(currentEntry.value,'guide',Object.values(currentEntry.value?.logistics||{})));
const resultLinks=computed(()=>evidenceLinks(resultEdition.value,'results',resultEdition.value?.results||[]));
const failedPhotos=ref(new Set());

function hidePhoto(url){failedPhotos.value.add(url);}
function visiblePhotos(images){
  const seen=new Set();
  return images.filter(img=>{
    if(!img.url||failedPhotos.value.has(img.url)||seen.has(img.url))return false;
    seen.add(img.url);
    return true;
  });
}
function officialPhotos(edition,category){
  return (edition?.officialResources||[])
    .filter(item=>item.category===category&&item.inlineImage===true&&safeSourceUrl(item.url).startsWith('https:'))
    .map(item=>({url:item.url,caption:item.title}));
}
function editionMaps(edition){
  const r=edition?.route;
  const uploaded=imageList(r?.images,r?.mapUrl,r?.mediaRights)
    .filter(img=>!/^\/marathon\/images\/race-archives\/.*-course\.png(?:$|[?#])/i.test(img.url));
  return visiblePhotos([...officialPhotos(edition,'route-map'),...uploaded]);
}
const routeRevision=computed(()=>{
  const comparison=routeEdition.value?.route?.revision;
  return comparison?.previousYear && comparison.before && comparison.after && factSources(comparison).length ? comparison : null;
});
const focusStage=computed(()=>{
  const stages=routeEdition.value?.route?.roadbook || [];
  const index=stages.findIndex(stage=>stage.focus && stage.analysis);
  return index<0?null:{...stages[index],index};
});
function scrollStage(index){document.getElementById('course-stage-'+index)?.scrollIntoView({block:'start'});}
const routeSupport=computed(()=>[
 ...facts(routeEdition.value?.logistics?.transport,[['start','前往起点'],['finish','终点离场']]),
 ...facts(routeEdition.value?.logistics?.raceDay,[['aidStations','沿途补给']])
]);
const routeLinks=computed(()=>evidenceLinks(routeEdition.value,'route-map',[routeEdition.value?.route]));
const routeImages=computed(()=>editionMaps(routeEdition.value));
const otherMapYears=computed(()=>editions.value.filter(e=>String(e.year)!==routeYear.value&&editionMaps(e).length).map(e=>String(e.year)));
function canExhibit(item) {
  if (!['参赛包','完赛包'].includes(item.category)) return true;
  return Boolean(item.inventoryComplete && item.collectionStage && item.sourceIds?.length && item.items?.length && (item.imageUrl || item.images?.length));
}
const exhibitCategory={'奖牌':'medal','参赛服':'shirt','参赛包':'race-kit','完赛包':'finish-kit'};
function exhibitLinks(edition,category){
  if(['参赛包','完赛包'].includes(category) && !edition.gear?.some(item=>item.category===category && canExhibit(item))) return [];
  return officialResources(edition,exhibitCategory[category]);
}
const visibleGalleryTypes=computed(()=>galleryTypes.filter(type=>{
  const within=editions.value.filter(e=>!galleryYear.value||String(e.year)===String(galleryYear.value));
  if(type.id==='albums') return albums.value.length>0;
  return within.some(e=>e.gear?.some(item=>item.category===type.id&&canExhibit(item)) || exhibitLinks(e,type.id).length);
}));
const galleryEntries=computed(()=>editions.value
  .filter(edition=>!galleryYear.value||String(edition.year)===galleryYear.value)
  .map(edition=>({year:edition.year,links:exhibitLinks(edition,gallery.value),items:(edition.gear||[])
    .filter(item=>item.category===gallery.value && canExhibit(item))
    .map(gear=>({gear,images:visiblePhotos(imageList(gear.images,gear.imageUrl,gear.mediaRights))}))}))
   .filter(group=>group.items.length || group.links.length));
const albums=computed(()=>[...(archive.value?.photoAlbums||[])].filter(e=>e.media?.length&&(!galleryYear.value||String(e.year)===galleryYear.value)).sort((a,b)=>Number(b.year)-Number(a.year)));
const updateChannels=[{id:'all',label:'全部动态'},{id:'stories',label:'赛事故事'},{id:'news',label:'相关新闻'}];
const updates=computed(()=>archiveUpdates(archive.value,sources.value,editions.value));
const updateYears=computed(()=>[...new Set([...years.value,...updates.value.flatMap(item=>item.years)])].sort((a,b)=>Number(b)-Number(a)));
function updateTypeFromQuery(){
  if(route.query.type==='stories'||route.query.tab==='stories')return 'stories';
  return route.query.type==='news'?'news':'all';
}
const currentNews=computed(()=>{
  const items=updates.value.filter(item=>(updatesType.value==='all'||item.channel===updatesType.value) && (!storyYear.value||item.years.includes(storyYear.value)));
  const lead=items.find(item=>item.authored&&item.channel==='news') || items.find(item=>item.authored);
  return lead?[lead,...items.filter(item=>item!==lead)]:items;
});
watch(visibleGalleryTypes,items=>{
  if(!items.some(item=>item.id===gallery.value))gallery.value=items[0]?.id||'';
},{flush:'post'});
function safeSourceUrl(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}}
function factSources(item){return sources.value.filter(source=>source.safeUrl&&item.sourceIds?.includes(source.id));}
function statusLabel(value){return {completed:'已举办',scheduled:'已公告',cancelled:'已取消',postponed:'延期',upcoming:'待举办'}[value]||value;}
function certification(x){return x.label+(x.year?' · '+x.year:'');}function setTab(value){tab.value=value;}
async function openBeijingCategory(section, selection) {
  if(section === 'results') {
    resultsYear.value = String(selection);
    setTab(section);
  } else if(section === 'gallery' && selection) {
    gallery.value = selection;
    galleryYear.value = '';
    setTab(section);
  } else {
    openLatest(section);
  }
  await nextTick();
  categoryContent.value?.scrollIntoView({ block: 'start' });
  categoryNav.value?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
}
function openLatest(section) {
  if(!latest.value) return;
  const year=String(latest.value.year);
  if(section==='entry') {entryYear.value=year;entryType.value='registration';}
  if(section==='route') routeYear.value=year;
  if(section==='gallery') {
    gallery.value='参赛服';
    galleryYear.value=year;
  }
  if(section==='updates') {
    updatesType.value='all';
    storyYear.value=year;
  }
  setTab(section);
}
function applyQuery(){
  tab.value=normalized(route.query.tab);
  if(tab.value==='entry')entryType.value=route.query.section==='guide'||route.query.tab==='logistics'?'guide':'registration';
  if(tab.value==='updates')updatesType.value=updateTypeFromQuery();
  const year=String(route.query.year||''),valid=years.value.includes(year);
  if(tab.value==='gallery'){
    galleryYear.value=valid?year:'';
    const items=visibleGalleryTypes.value;
    gallery.value=items.some(item=>item.id===route.query.category)?String(route.query.category):(items[0]?.id||'');
  }
  if(tab.value==='updates')storyYear.value=updateYears.value.includes(year)?year:'';
  if(valid){
    if(tab.value==='entry')entryYear.value=year;
    if(tab.value==='route')routeYear.value=year;
    if(tab.value==='results')resultsYear.value=year;
  }
}function openReader(item){imageSet.value=[];reading.value=item;reader.value?.showModal();}function closeReader(){reader.value?.close();}function openImage(item,title,images=[item],index=0){imageSet.value=images;imageIndex.value=index;reading.value={title,image:item.url,caption:item.caption,credit:item.mediaRights?.attribution||item.credit};if(!reader.value?.open)reader.value?.showModal();}function changeImage(delta){if(!imageSet.value.length)return;imageIndex.value=(imageIndex.value+delta+imageSet.value.length)%imageSet.value.length;const img=imageSet.value[imageIndex.value];reading.value={...reading.value,image:img.url,caption:img.caption,credit:img.mediaRights?.attribution||img.credit};}function openAlbum(item){imageSet.value=[];reading.value={title:item.title,media:item.media};reader.value?.showModal();}
async function load() {
  const ticket=++sequence;
  loading.value=true;
  error.value='';
  heroFailed.value=false;
  illustrationFailed.value=false;
  historyExpanded.value=false;
  failedPhotos.value.clear();
  try {
    const d=await api('/race-catalog/'+encodeURIComponent(String(route.params.id)));
    if(ticket!==sequence) return;
    race.value=d.race;
    archive.value=d.archive;
    related.value=d.relatedRaces||[];
    const initial=[d.defaultYear,d.latestYear,years.value[0]].map(value=>String(value||'')).find(year=>years.value.includes(year))||'';
    const linked=String(fromRace.value?.raceDate||'').slice(0,4);
    const preferred=String(route.query.year||linked);
    const valid=years.value.includes(preferred);
    const currentTab=normalized(route.query.tab);
    // The overview reached from registration retains that edition for its entry tab.
    entryYear.value=currentTab==='entry'&&valid?preferred:currentTab==='overview'&&years.value.includes(linked)?linked:(years.value[0]||initial);
    routeYear.value=currentTab==='route'&&valid?preferred:initial;
    resultsYear.value=currentTab==='results'&&valid?preferred:String(editions.value.find(e=>e.results?.length)?.year||initial);
    galleryYear.value='';
    storyYear.value='';
    applyQuery();
  } catch(e) {
    if(ticket===sequence) error.value=e.message||'赛事档案暂时无法加载';
  } finally {
    if(ticket===sequence) loading.value=false;
  }
}
watch([tab,entryYear,routeYear,resultsYear,gallery,galleryYear,storyYear,entryType,updatesType],()=>{if(!archive.value||loading.value)return;const year=tab.value==='entry'?entryYear.value:tab.value==='route'?routeYear.value:tab.value==='results'?resultsYear.value:tab.value==='gallery'?galleryYear.value:tab.value==='updates'?storyYear.value:'';router.replace({query:{...route.query,tab:tab.value,year:year||undefined,section:tab.value==='entry'?entryType.value:undefined,category:tab.value==='gallery'?gallery.value:undefined,type:tab.value==='updates'&&updatesType.value!=='all'?updatesType.value:undefined}});},{flush:'post'});
watch(()=>route.params.id,load,{immediate:true});watch(()=>route.query,()=>{if(!loading.value)applyQuery();});onBeforeUnmount(()=>sequence++);
</script>
<style scoped src="../race-archive-category.css">.route-photo-group .gallery-picture{flex:0 0 min(90%,48rem)}.route-photo-group .course-image{height:auto}.official-resource{display:block;width:fit-content;max-width:100%;margin:8px 0;color:#9c3530;line-height:1.5;overflow-wrap:anywhere;text-decoration:underline;text-underline-offset:3px}.collection-copy h3{font-size:1rem;margin:.25rem 0}.fact-evidence{margin:12px 0;font-size:.875rem}.fact-evidence summary{cursor:pointer}
</style>
<style scoped>
.hero-city{position:absolute;inset:0;display:flex;align-items:center;justify-content:flex-end;padding-right:8%;background:#343036;color:#ffffff18;font-size:100px;font-weight:600;letter-spacing:0;overflow:hidden}.archive-prose{font-size:16px;line-height:1.9;white-space:pre-line;overflow-wrap:anywhere}.edition-caption{font-size:12px;color:#777;line-height:1.8;margin:14px 0;overflow-wrap:anywhere}.archive-history{list-style:none;padding:0;margin:20px 0}.archive-history li{display:grid;grid-template-columns:70px minmax(0,1fr);gap:16px;padding:16px 0;border-top:1px solid #eee}.archive-history time{font-size:13px;color:#ff1838}.archive-history h4,.archive-record h4{margin:0;font-size:16px;font-weight:600}.archive-history p{font-size:16px;line-height:1.9;margin:8px 0 0;color:#555;white-space:pre-line;overflow-wrap:anywhere}.entry-notes{border-left:2px solid #ff1838;padding-left:16px;margin-bottom:22px}.event-projects{margin:24px 0}.event-projects .fact{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.editorial-tip{margin-top:24px;border-top:1px solid #eee;padding-top:12px}.archive-records{margin-bottom:36px}.archive-record{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 20px;padding:20px 0;border-bottom:1px solid #eee}.archive-record p{margin:8px 0 0;line-height:1.8;overflow-wrap:anywhere}.archive-record strong{font-size:25px;color:#1a1a1a;font-variant-numeric:tabular-nums;white-space:nowrap}.archive-record .edition-caption{grid-column:1/-1}.archive-source-credit{font-size:12px;line-height:1.9;color:#777}.intro-text{font-size:16px!important;line-height:1.9!important}.dialog-content>p{font-size:16px;line-height:1.9}.road-order{max-height:620px;overflow-y:auto}.archive-records .minor-heading{margin-bottom:10px}@media(max-width:350px){.archive-history li{grid-template-columns:58px minmax(0,1fr);gap:12px}.archive-record{gap:8px 12px}.archive-record strong{font-size:22px}.hero-city{font-size:78px}}
.story-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.image-controls{display:flex;align-items:center;justify-content:space-between;margin-top:18px;font-size:13px;color:#777}.image-controls button{min-height:44px;background:#f7f7f7;padding:8px 14px;border-radius:4px}.route-layout>*{min-width:0}.main-tabs{overflow:hidden}.page-content{min-width:0}.versions{max-width:calc(100% + 44px)}
.event-shell{--paper:#fff;--ink:#1a1a1a;--muted:#777;--rule:#eee;--red:var(--guide-copper);--green:var(--guide-copper);--serif:Georgia,"Songti SC",serif;margin:0 auto;min-height:100vh;background:var(--paper);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}.feature{padding-bottom:88px;min-height:280px}.feature p{max-width:100%}.archive-state{padding:60px 24px;text-align:center;color:#777}.archive-state button{min-height:44px;margin-left:10px;color:#ff1838;background:transparent}.return-link{display:inline-flex;min-height:44px;align-items:center;margin-bottom:20px;color:#ff1838;font-size:14px;text-decoration:none}.minor-heading{font-size:18px;font-weight:600}.tile-mark{display:block;margin-bottom:15px;font:italic 35px Georgia,serif;color:#999}.compare-row b{font-size:15px;line-height:1.6;letter-spacing:0;overflow-wrap:anywhere}.gallery-picture{flex:0 0 45%;background:#f5f5f5;padding:0;overflow:hidden;border-radius:4px;scroll-snap-align:start;text-align:left}.gallery-picture img{display:block;width:100%;height:280px;object-fit:contain}.gallery-picture span{display:block;padding:10px;font-size:12px}.album-card{background:#f7f7f7;padding:0;text-align:left;border-radius:4px;overflow:hidden}.album-card img{width:100%;aspect-ratio:1.3;object-fit:cover;display:block}.album-card div{padding:16px}.album-card strong,.album-card span{display:block}.album-card span{font-size:12px;margin-top:8px;color:#777}.course-image{display:block;max-width:100%;max-height:650px;margin:auto;object-fit:contain}.reader-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:20px}.reader-grid button{padding:0;background:none}.reader-grid img{width:100%;aspect-ratio:1;object-fit:cover}@media(max-width:700px){.gallery-picture{flex-basis:78%}.gallery-picture img{height:265px}}
.hero.has-landmark{background:linear-gradient(125deg,#49313b,#262730)}
.hero .hero-landmark{position:absolute;top:38px;right:5%;width:min(42%,430px);height:74%;object-fit:contain;object-position:center;opacity:.86}
@media(max-width:700px){.hero .hero-landmark{top:34px;right:7%;width:min(56%,245px);height:66%}}

.annual-heading {
  align-items: center;
  margin-bottom: 14px;
}
.annual-heading h2 {
  margin: 0;
}
.annual-heading .select-year {
  flex: none;
  min-width: 104px;
  font-variant-numeric: tabular-nums;
}
.source-card:focus-visible,
.latest-actions button:focus-visible,
.alternate-years button:focus-visible {
  outline: 2px solid #a81733;
  outline-offset: 2px;
}
.annual-section {
  min-width: 0;
  margin-top: 25px;
  padding-top: 18px;
  border-top: 1px solid #e8e4e5;
}
.source-panel {
  min-width: 0;
  margin: 0 0 20px;
  padding: 16px;
  border: 1px solid #eadfe2;
  border-radius: 12px;
  background: #fdf9fa;
}
.source-panel .minor-heading {
  margin: 0 0 7px;
}
.official-resource.source-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  margin: 8px 0 0;
  padding: 8px 12px;
  border: 1px solid #e6d9dd;
  border-radius: 8px;
  background: #fff;
  color: #a81733;
  font-size: 14px;
  text-decoration: none;
}
.collection-copy {
  margin-top: 12px;
}
.source-card:hover span:first-child {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.alternate-years {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: #666;
  font-size: 13px;
}
.alternate-years button {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid #e6d9dd;
  border-radius: 8px;
  background: #fff;
  color: #a81733;
  font-size: 13px;
}
.overview-edition {
  margin: 28px 0;
  border: 1px solid #f1dce0;
  border-radius: 16px;
  background: #fff;
}
.overview-edition-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px 10px;
  padding: 18px clamp(14px, 3vw, 24px);
  border-radius: 15px 15px 0 0;
  background: #fff3f5;
}
.overview-edition-header h3 {
  font-size: clamp(20px, 3vw, 25px);
  font-weight: 700;
  line-height: 1.3;
}
.overview-edition-header p {
  grid-column: 1 / -1;
  color: #645359;
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.overview-edition-header time {
  padding: 4px 8px;
  border-radius: 6px;
  background: #fff;
  color: #9d243c;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.latest-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 12px clamp(12px, 2.5vw, 18px);
}
.latest-actions button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: 44px;
  padding: 8px 10px;
  border: 1px solid #ede5e7;
  border-radius: 10px;
  background: #fff;
  text-align: left;
  font-size: 14px;
  font-weight: 600;
}
.latest-actions .overview-route {
  grid-column: 1 / -1;
  min-height: 62px;
  padding: 10px 12px;
  border-color: #f2dce0;
  background: #fff8f9;
}
.overview-route strong {
  color: #9d243c;
  font-size: 16px;
}
.overview-route-stops {
  display: block;
  margin-top: 3px;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.overview-route-stops > span {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 7px;
}
.overview-route-stops > span > span:first-child {
  color: #645359;
}
.overview-arrow {
  flex: none;
  color: #9d243c;
  font-size: 20px;
  line-height: 1;
}
@media (min-width: 760px) {
  .latest-actions {
    grid-template-columns: minmax(0, 2fr) repeat(2, minmax(0, 1fr));
  }
  .latest-actions .overview-route {
    grid-column: auto;
  }
}
.archive-road-reading {
  margin-bottom: 12px;
}
.archive-road-reading .road-order {
  max-height: none;
  margin: 0;
}
.archive-road-reading .entry-hint {
  margin-top: 6px;
}
.result-status {
  margin-bottom: 12px;
  padding: 12px 0;
}
.subnav.gallery-filters {
  flex-wrap: wrap;
  overflow: visible;
  margin-right: 0;
  padding-right: 0;
}
</style>
<style scoped src="../race-archive-entry.css"></style>
<style scoped src="../beijing-archive-cover.css"></style>
<style scoped src="../archive-journal.css"></style>
