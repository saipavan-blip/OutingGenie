import { CATEGORIES, getPlaces } from "./api.js";
import { recommend } from "./rl.js";
import { saveMember, watchMembers, getStats, feedback } from "./db.js";

const $ = id => document.getElementById(id);
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const STARTS = {
  "VIT-AP": { lat: 16.4945, lng: 80.4990 },
  "Mandadam": { lat: 16.525, lng: 80.512 },
  "Vijayawada": { lat: 16.511, lng: 80.632 }
};

const url = new URL(location.href);
let gid = url.searchParams.get("g");
if (!gid) {
  gid = Math.random().toString(36).slice(2, 8);
  url.searchParams.set("g", gid);
  history.replaceState(null, "", url);
}

let members = [];
const rejected = [];

for (const c of Object.keys(CATEGORIES)) {
  const label = el("label", " " + c);
  const box = Object.assign(document.createElement("input"), { type: "checkbox", value: c });
  label.prepend(box);
  $("interests").append(label);
}
for (const s of Object.keys(STARTS)) $("start").append(el("option", s));

const say = text => $("status").textContent = text;
say("Group " + gid + " ready");

watchMembers(gid, list => {
  members = list;
  $("members").replaceChildren(...list.map(m =>
    el("li", `${m.name}: ₹${m.budget}, ${m.interests.join(", ")}`)));
});

$("share").onclick = async () => {
  await navigator.clipboard.writeText(location.href);
  say("Link copied");
};

$("form").onsubmit = async e => {
  e.preventDefault();
  const interests = [...document.querySelectorAll("#interests input:checked")].map(i => i.value);
  if (!interests.length) return say("Choose at least one interest");
  try {
    await saveMember(gid, { name: $("name").value.trim(), budget: +$("budget").value, interests });
    say("Your choice is saved");
  } catch (err) { say(err.message); }
};

async function generate() {
  if (!members.length) return say("Save at least one member first");
  say("Finding places...");
  $("plans").replaceChildren();
  try {
    const start = STARTS[$("start").value];
    const interests = [...new Set(members.flatMap(m => m.interests))];
    const places = await getPlaces(start, interests);
    const plans = await recommend(places, members, start, getStats, rejected);
    say(plans.length ? "Here are your plans" : "No places found. Increase budget or add interests.");
    $("plans").replaceChildren(...plans.map(card));
  } catch (err) { say(err.message); }
}

function card(p) {
  const div = document.createElement("div");
  div.className = "plan";
  const like = el("button", "Like");
  const change = el("button", "Change");
  like.onclick = async () => {
    like.disabled = change.disabled = true;
    await feedback(p.key, true);
    say("Thanks, saved");
  };
  change.onclick = async () => {
    like.disabled = change.disabled = true;
    await feedback(p.key, false);
    rejected.push(p.name);
    await generate();
  };
  div.append(el("h3", p.name), el("p", `${p.category}, about ₹${p.total} per person`), like, change);
  return div;
}

$("generate").onclick = generate;
