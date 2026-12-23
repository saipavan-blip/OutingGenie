import { GEOAPIFY_KEY } from "./config.js";

// cost = our own estimate per person, the API does not give prices
export const CATEGORIES = {
  food: { code: "catering.restaurant", cost: 250 },
  cafe: { code: "catering.cafe", cost: 150 },
  park: { code: "leisure.park", cost: 20 },
  temple: { code: "religion.place_of_worship", cost: 0 },
  heritage: { code: "tourism.sights", cost: 30 },
  movie: { code: "entertainment.cinema", cost: 200 },
  museum: { code: "entertainment.museum", cost: 20 },
  shopping: { code: "commercial.shopping_mall", cost: 0 }
};

export async function getPlaces(start, interests) {
  const lists = await Promise.all(interests.map(async name => {
    const { code, cost } = CATEGORIES[name];
    const url = `https://api.geoapify.com/v2/places?categories=${code}` +
      `&filter=circle:${start.lng},${start.lat},20000` +
      `&bias=proximity:${start.lng},${start.lat}&limit=20&apiKey=${GEOAPIFY_KEY}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Places API error " + res.status);
    const data = await res.json();
    return data.features
      .filter(f => f.properties.name)
      .map(f => ({ name: f.properties.name, category: name, cost,
                   lat: f.properties.lat, lng: f.properties.lon }));
  }));
  return [...new Map(lists.flat().map(p => [p.name, p])).values()];
}
