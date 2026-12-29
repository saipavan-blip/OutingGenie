// Contextual Thompson Sampling
const gamma = n => { let t = 0; for (let i = 0; i < n; i++) t -= Math.log(1 - Math.random()); return t; };
export const sampleBeta = (a, b) => { const x = gamma(a); return x / (x + gamma(b)); };

// per person fare estimates for one way
export const VEHICLES = {
  "Own bike": d => 3 * d,
  "Bike taxi": d => 20 + 6 * d,
  "Auto": d => (30 + 13 * d) / 3,
  "Cab": d => (60 + 14 * d) / 4
};

export function km(a, b) {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r);
  return Math.hypot(x, (b.lat - a.lat) * r) * 6371 * 1.3;
}
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
const mostCommon = list => [...list].sort((a, b) =>
  list.filter(x => x === b).length - list.filter(x => x === a).length)[0];

// time and vehicle that suit the whole group
export function groupContext(members) {
  const from = members.map(m => m.from).sort().at(-1);
  const to = members.map(m => m.to).sort()[0];
  return {
    from, to, free: mins(to) - mins(from),
    budget: Math.min(...members.map(m => m.budget)),
    vehicle: mostCommon(members.map(m => m.vehicle)),
    interests: members.flatMap(m => m.interests),
    slot: mins(from) < 720 ? "morning" : mins(from) < 1020 ? "afternoon" : "evening"
  };
}

export async function recommend(places, members, start, getStats, rejected, getRating) {
  const g = groupContext(members);
  const context = `${g.budget < 400 ? "low" : "high"}_${g.slot}_${mostCommon(g.interests)}`;
  const cache = {}, scored = [];
  for (const p of places) {
    const d = km(start, p);
    const total = Math.round(p.cost + 2 * VEHICLES[g.vehicle](d));
    const travel = Math.round(d / 25 * 60); // 25 km per hour
    if (total > g.budget || 2 * travel + 60 > g.free || rejected.includes(p.name)) continue;
    const key = `${context}_${p.category}`;
    cache[key] ??= await getStats(key);
    const { s = 0, f = 0 } = cache[key];
    const happy = members.filter(m => m.interests.includes(p.category)).length;
    const rating = await getRating(p.name);
    const score = 0.45 * sampleBeta(s + 1, f + 1) + 0.3 * happy / members.length + 0.25 * rating.avg / 5;
    scored.push({ ...p, key, total, travel, happy, rating, score });
  }
  scored.sort((a, b) => b.score - a.score);
  // prefer different categories in the top 3
  const first = scored.filter((p, i) => scored.findIndex(q => q.category === p.category) === i);
  return [...first, ...scored.filter(p => !first.includes(p))].slice(0, 3);
}
