// Contextual Thompson Sampling
const gamma = n => {
  let t = 0;
  for (let i = 0; i < n; i++) t -= Math.log(1 - Math.random());
  return t;
};
export const sampleBeta = (a, b) => {
  const x = gamma(a);
  return x / (x + gamma(b));
};

export function km(a, b) {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r);
  const y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371 * 1.3; // approx road distance
}

// place cost + round trip auto fare shared by 3
export const totalCost = (place, start) =>
  Math.round(place.cost + 2 * (30 + 13 * km(start, place)) / 3);

export async function recommend(places, members, start, getStats, rejected = []) {
  const budget = Math.min(...members.map(m => m.budget));
  const all = members.flatMap(m => m.interests);
  const count = c => all.filter(i => i === c).length;
  const top = [...all].sort((a, b) => count(b) - count(a))[0];
  const context = (budget < 400 ? "low" : "high") + "_" + top;

  const ok = places.filter(p => totalCost(p, start) <= budget && !rejected.includes(p.name));
  const cache = {};
  const scored = [];
  for (const p of ok) {
    const key = context + "_" + p.category;
    cache[key] ??= await getStats(key);
    const { s = 0, f = 0 } = cache[key];
    const match = count(p.category) / members.length;
    const score = 0.6 * sampleBeta(s + 1, f + 1) + 0.4 * match;
    scored.push({ ...p, key, total: totalCost(p, start), score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}
