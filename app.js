import { CATEGORIES, getPlaces } from "./api.js";
import { recommend, groupContext, VEHICLES } from "./rl.js";
import { login, onUser, read, write, list, watch, getStats, feedback } from "./db.js";
import { GEOAPIFY_KEY } from "./config.js";

const $ = id => document.getElementById(id);
const el = (tag, text = "") => Object.assign(document.createElement(tag), { textContent: text });
const btn = (text, fn) => Object.assign(el("button", text), { type: "button", onclick: fn });
const say = t => $("status").textContent = t;
const clean = t => t.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
const DAY = 86400000;
let user, gid, group, members = [], votes = [], map, marker, busy = false;

for (const c of Object.keys(CATEGORIES)) {
  const label = el("label", c);
  label.prepend(Object.assign(el("input"), { type: "checkbox", value: c }));
  $("interests").append(label);
}
for (const v of [...Object.keys(VEHICLES), "Other"]) $("vehicle").append(el("option", v));
$("vehicle").onchange = () => $("ownvehicle").hidden = $("vehicle").value !== "Other";

$("login").onclick = () => login().catch(e => say(e.message));
onUser(async u => {
  if (!u || u.isAnonymous) return say("Sign in to continue");
  user = u;
  $("login").hidden = true;
  say("Hello " + u.displayName);
  const code = new URLSearchParams(location.search).get("g");
  if (code) return enter(code);
  $("lobby").hidden = false;
  const mine = await list("users", u.uid, "groups");
  $("mine").replaceChildren(...mine.filter(g => Date.now() < g.expires)
    .map(g => btn(`${g.name} (${g.code})`, () => enter(g.code))));
});

$("create").onclick = async () => {
  const name = $("gname").value.trim();
  const deadline = new Date($("deadline").value).getTime();
  if (!name || !(deadline > Date.now())) return say("Enter a name and a future joining time");
  const code = String(Math.floor(100000 + Math.random() * 900000));
  if (await read("groups", code)) return say("Please press Create again");
  await write({ name, deadline, expires: deadline + DAY, owner: user.uid }, "groups", code);
  enter(code);
};
$("join").onclick = () => {
  const code = $("code").value.match(/\d{6}/)?.[0];
  code ? enter(code) : say("Enter a 6 digit code or link");
};

async function enter(code) {
  const g = await read("groups", code);
  if (!g) return say("Group not found");
  if (Date.now() > g.expires) return say("This group has expired");
  const member = await read("groups", code, "members", user.uid);
  if (!member) {
    if (Date.now() > g.deadline) return say("Sorry, the time to join is over");
    await write({ name: user.displayName, email: user.email }, "groups", code, "members", user.uid);
  }
  await write({ code, name: g.name, expires: g.expires }, "users", user.uid, "groups", code);
  gid = code;
  group = g;
  history.replaceState(null, "", "?g=" + code);
  $("lobby").hidden = true;
  $("room").hidden = false;
  $("title").textContent = `${g.name}, code ${code}`;
  $("organiser").hidden = g.owner !== user.uid;
  if (g.owner === user.uid) makeMap();
  watch(x => { group = x; render(); }, "groups", code);
  watch(x => { members = x; render(); }, "groups", code, "members");
  watch(x => { votes = x; render(); }, "groups", code, "votes");
  setInterval(tick, 1000);
}

const ready = () => members.filter(m => m.interests);

function tick() {
  const left = group.deadline - Date.now();
  const s = Math.max(0, Math.floor(left / 1000));
  $("timer").textContent = left > 0
    ? `Joining closes in ${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m ${s % 60}s`
    : "Joining time is over";
  $("form").hidden = left <= 0;
  // no server: the organiser's open page makes the plans
  if (left <= 0 && !group.plans && group.owner === user.uid && ready().length) generate();
}

function render() {
  $("count").textContent = `Members (${members.length})`;
  $("members").replaceChildren(...members.map(m => el("li", m.interests
    ? `${m.name}: ${m.interests.join(", ")}. ₹${m.budget}, ${m.from} to ${m.to}, ${m.vehicle}`
    : `${m.name}: joined, choice not saved yet`)));
  if (group.plans) $("plans").replaceChildren(...group.plans.map((p, i) => {
    const div = el("div");
    div.className = "plan";
    const n = votes.filter(v => v.round === group.round && v.choice === i).length;
    div.append(el("h3", p.name), el("p", p.text), el("p", "Votes: " + n));
    if (!group.final) {
      div.append(btn("Vote", () =>
        write({ choice: i, round: group.round }, "groups", gid, "votes", user.uid)));
      if (group.owner === user.uid) div.append(btn("Finalise", () => finalise(i)));
    }
    return div;
  }));
  $("suggest").textContent = group.plans ? "Suggest other plans" : "Make 3 plans now";
  $("suggest").hidden = !!group.final;
  $("final").hidden = !group.final;
  $("finaltext").textContent = group.final || "";
}

$("form").onsubmit = async e => {
  e.preventDefault();
  const interests = [...document.querySelectorAll("#interests input:checked")].map(i => i.value);
  const own = clean($("custom").value);
  if (own) interests.push(own);
  if (!interests.length) return say("Choose or type an interest");
  if ($("from").value >= $("to").value) return say("End time must be after start time");
  const vehicle = $("vehicle").value === "Other"
    ? $("ownvehicle").value.trim() || "Other" : $("vehicle").value;
  try {
    await write({ interests, vehicle, budget: +$("budget").value,
      from: $("from").value, to: $("to").value }, "groups", gid, "members", user.uid);
    say("Saved");
  } catch { say("Could not save. Joining time may be over."); }
};

// typed interests are searched as place names
async function searchPlaces(text, start) {
  const res = await fetch("https://api.geoapify.com/v1/geocode/search?type=amenity&limit=5" +
    `&text=${encodeURIComponent(text)}&filter=circle:${start.lng},${start.lat},20000&apiKey=${GEOAPIFY_KEY}`);
  const data = await res.json();
  return (data.features || []).filter(f => f.properties.name).map(f => ({
    name: f.properties.name, category: text, cost: 200,
    lat: f.properties.lat, lng: f.properties.lon }));
}

async function generate() {
  if (busy) return;
  const people = ready();
  if (!people.length) return say("No choices saved yet");
  const g = groupContext(people);
  if (g.free <= 0) return say("Members have no common free time");
  busy = true;
  say("Finding places...");
  try {
    VEHICLES[g.vehicle] ??= VEHICLES.Auto; // typed vehicle uses auto fare
    const start = group.start || { lat: 16.4945, lng: 80.499, label: "VIT-AP" };
    const wanted = [...new Set(g.interests)];
    const places = (await Promise.all([
      getPlaces(start, wanted.filter(w => CATEGORIES[w])),
      ...wanted.filter(w => !CATEGORIES[w]).map(w => searchPlaces(w, start))
    ])).flat();
    const rejected = group.rejected || [];
    const found = await recommend(places, people, start, getStats, rejected);
    if (!found.length) return say("Nothing new fits. Try another meeting point.");
    const plans = found.map(p => ({ name: p.name, key: p.key,
      text: `${p.category}, about ₹${p.total} per person\n${g.from} to ${g.to}\n` +
        `Meet at ${start.label}\n${g.vehicle}, about ${p.travel} min\n` +
        `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` }));
    for (const old of group.plans || []) await feedback(old.key, false);
    await write({ plans, round: (group.round || 0) + 1,
      rejected: [...rejected, ...found.map(p => p.name)] }, "groups", gid);
    say("Plans are ready. Vote now.");
  } catch (e) { say(e.message); }
  finally { busy = false; }
}
$("suggest").onclick = generate;

async function finalise(i) {
  await Promise.all(group.plans.map((p, k) => feedback(p.key, k === i)));
  await write({ final: `${group.plans[i].name}\n${group.plans[i].text}` }, "groups", gid);
}

function makeMap() {
  const s = group.start || { lat: 16.4945, lng: 80.499, label: "VIT-AP" };
  map = L.map("map").setView([s.lat, s.lng], 12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);
  marker = L.marker([s.lat, s.lng]).addTo(map);
  map.on("click", e => setStart(e.latlng.lat, e.latlng.lng, "Point picked on map"));
  $("picked").textContent = s.label;
}
function setStart(lat, lng, label) {
  marker.setLatLng([lat, lng]);
  map.setView([lat, lng], 13);
  $("picked").textContent = label;
  write({ start: { lat, lng, label } }, "groups", gid);
}
let wait;
$("search").oninput = () => {
  clearTimeout(wait);
  wait = setTimeout(async () => {
    const res = await fetch("https://api.geoapify.com/v1/geocode/autocomplete?limit=5&filter=countrycode:in" +
      `&text=${encodeURIComponent($("search").value)}&apiKey=${GEOAPIFY_KEY}`);
    const data = await res.json();
    $("results").replaceChildren(...(data.features || []).map(f =>
      btn(f.properties.formatted, () => {
        setStart(f.properties.lat, f.properties.lon, f.properties.formatted);
        $("results").replaceChildren();
      })));
  }, 400);
};

const whatsapp = t => open("https://wa.me/?text=" + encodeURIComponent(t));
$("whatsapp").onclick = () => whatsapp(`Join ${group.name}, code ${gid}, before ` +
  `${new Date(group.deadline).toLocaleString()}: ${location.href}`);
$("sharefinal").onclick = () => whatsapp(group.final);
$("mail").onclick = () => location.href = `mailto:${members.map(m => m.email).join(",")}` +
  `?subject=${encodeURIComponent("Our outing plan")}&body=${encodeURIComponent(group.final)}`;
$("download").onclick = () => Object.assign(el("a"), {
  href: URL.createObjectURL(new Blob([group.final])), download: "outing-plan.txt" }).click();
