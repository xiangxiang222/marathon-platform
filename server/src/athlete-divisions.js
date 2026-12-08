'use strict';

const edition = require('../../shared/china-marathon-divisions.json');
const stories = require('../../shared/china-marathon-division-profiles.json');
const labels = { professional: '专业组', amateur: '大众跑者' };
const divisionLimit = 20;
const genders = ['men', 'women'];

function parseDivision(value) {
  return typeof value === 'string' && Object.hasOwn(labels, value) ? value : '';
}

function seconds(mark) {
  return mark.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

function buildDivisionEdition(data) {
  const byId = new Map(data.athletes.map(athlete => [athlete.profileId, athlete]));
  const ranked = new Map();
  const groups = {};

  for (const division of Object.keys(labels)) {
    groups[division] = Object.fromEntries(genders.map(gender => {
      const rankedIds = data.athletes
        .filter(athlete => athlete.gender === gender && athlete.status === division
          && athlete.pb && athlete.activity
          && athlete.pb.date <= data.asOf
          && athlete.activity.date >= data.activityWindowStart && athlete.activity.date <= data.asOf
          && athlete.identity.asOf <= data.asOf
          && (!athlete.identity.effectiveFrom || athlete.identity.effectiveFrom <= data.asOf))
        .sort((a, b) => seconds(a.pb.mark) - seconds(b.pb.mark) || a.pb.date.localeCompare(b.pb.date)
          || a.profileId.localeCompare(b.profileId))
        .slice(0, divisionLimit);

      let rank;
      rankedIds.forEach((athlete, index) => {
        if (athlete.pb.mark !== rankedIds[index - 1]?.pb.mark) rank = index + 1;
        const { mark, date, venue, sourceUrl } = athlete.pb;
        ranked.set(athlete.profileId, { division, rank, asOf: data.asOf, mark, date, venue, sourceUrl });
      });
      return [gender, rankedIds.map(athlete => athlete.profileId)];
    }));
  }

  function enrich(profile, useReviewedName = true) {
    const athlete = byId.get(profile.id);
    if (!athlete) return profile;
    const ranking = ranked.get(profile.id);
    const reviewed = useReviewedName && ranking && !profile.feature
      ? updateSeasonProfile(profile, athlete, ranking)
      : profile;
    return {
      ...reviewed,
      ...(useReviewedName ? { name: athlete.name } : {}),
      competitionIdentity: {
        status: athlete.status,
        ...athlete.identity,
        ...(athlete.pb?.identityLabel ? { pbIdentityLabel: athlete.pb.identityLabel } : {}),
      },
      ...(ranking ? { divisionRanking: ranking } : {}),
    };
  }

  function list(division, profiles) {
    const publicProfiles = new Map(profiles.map(profile => [profile.id, profile]));
    const publicIds = Object.fromEntries(genders.map(gender => [
      gender,
      groups[division][gender].filter(id => publicProfiles.has(id)),
    ]));
    const rows = genders.flatMap(gender => publicIds[gender].map(id => ({
      ...enrich(publicProfiles.get(id)),
      gender,
      divisionRank: ranked.get(id).rank,
    })));
    return {
      profiles: rows,
      meta: {
        selectedDivision: division,
        asOf: data.asOf,
        rankingNotice: labels[division] + '按榜单截止日的身份分组。男子、女子各列最多 ' + divisionLimit + ' 位，以获认可的全马个人最好枪声成绩排序，同成绩并列。',
        activityRule: '分榜要求在 ' + data.activityWindowStart + ' 至 ' + data.asOf + ' 至少完赛一场正式全马。',
        candidateScope: data.candidateScope,
        coverage: { men: publicIds.men.length, women: publicIds.women.length, total: rows.length },
      },
    };
  }

  return { athletes: data.athletes, enrich, list };
}

function updateSeasonProfile(profile, athlete, ranking) {
  const { mark, date, venue, sourceUrl } = ranking;
  if (profile.personalBest === mark && profile.eventDate === date) return profile;
  const hasGeneratedStory = profile.biographySource === 'world_athletics_records'
    && !profile.editorialOrigin && !profile.article?.editorial;
  return {
    ...profile,
    ...(hasGeneratedStory ? { bio: divisionProfile(athlete).bio, article: undefined } : {}),
    personalBest: mark,
    personalBestDisplay: mark,
    eventDate: date,
    eventName: venue,
    eventVenue: venue,
    personalRecords: [
      ...(profile.personalRecords || []).filter(record => record.discipline !== '全程马拉松'),
      { discipline: '全程马拉松', mark, date, venue, sourceUrl },
    ],
  };
}

function divisionProfile(athlete) {
  const { profileId, worldAthleticsId, name, gender, identity, pb } = athlete;
  const sources = [{ title: identity.sourceTitle, url: identity.sourceUrl }];
  if (pb) sources.push({ title: '全马个人最好成绩', url: pb.sourceUrl });
  return {
    id: profileId,
    worldAthleticsId,
    type: 'athlete',
    name,
    gender,
    bio: pb ? identity.label + '。在' + pb.venue + '跑出全马个人最好成绩 ' + pb.mark + '。' : identity.label + '。',
    personalBest: pb?.mark,
    eventDate: pb?.date,
    eventName: pb?.venue,
    eventVenue: pb?.venue,
    personalRecords: pb ? [{ ...pb, discipline: '全程马拉松' }] : [],
    sources,
  };
}

function withDivisionStory(profile) {
  const story = stories[profile.id];
  if (!story || profile.feature) return profile;
  const { title, lead, body, updatedAt, version, figures, portrait, photoReports } = story;
  const sources = [...(profile.sources || [])];
  let nextSource = 1 + Math.max(0, ...sources.map(source => Number(source.id?.slice(1)) || 0));
  const sourceIds = story.sources.map(({ label, url }) => {
    const existing = sources.find(source => source.url === url && source.id);
    if (existing) return existing.id;
    const id = 'S' + nextSource++;
    sources.push({ id, title: label, url, retrievedAt: updatedAt });
    return id;
  });
  return {
    ...profile,
    ...(portrait ? {
      avatar: portrait.src, avatarSourceUrl: portrait.sourceUrl,
      photoSourceTitle: portrait.credit, photoStatus: 'identified_portrait',
    } : {}),
    bio: lead,
    sources,
    article: {
      title, lead, updatedAt, version, sourceIds, editorial: true,
      figures: figures || [],
      photoReports: photoReports || [],
      body: body.replace(/\[S(\d+)\]/g, (reference, index) => '[' + (sourceIds[index - 1] || reference.slice(1, -1)) + ']'),
      characterCount: (body.match(/\p{Script=Han}/gu) || []).length,
    },
  };
}

const divisions = buildDivisionEdition(edition);
module.exports = { buildDivisionEdition, parseDivision, divisions, divisionProfile, withDivisionStory };
