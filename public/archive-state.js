let sharedState = { videos: [], scores: {} };
let connected = false;
const mediaTitles = {
  clips: ["Смешной дубль", "Тот самый танец", "Вечерняя прогулка"],
  photos: ["Общее фото", "Летний день", "Кадр из поездки"]
};
const initialScores = [
  [5,5,4,5,5,4], [5,5,5,5,5,5], [4,5,4,5,4,5], [5,4,5,4,5,5]
];
function keyFor(friend, kind, id) { return friend + "-" + kind + "-" + id; }
function scoreFor(friend, kind, id) {
  const value = sharedState.scores[keyFor(friend, kind, id)];
  if (Number.isInteger(value) && value >= 1 && value <= 5) return value;
  if (kind === "uploads") return null;
  return initialScores[friend][(kind === "clips" ? 0 : 3) + id];
}
function itemsFor(friend, type) {
  const demos = mediaTitles[type].map((title, id) => ({title, id, kind:type, photo:"media/" + friend + "-photo-" + id + ".jpg",
    src:type === "clips" ? "media/" + friend + "-clip-" + id + ".webm" : null}));
  if (type !== "clips") return demos;
  const uploads = sharedState.videos.filter(v => v.friend === friend).sort((a,b) => b.created-a.created)
    .map(v => ({title:v.title,id:v.id,kind:"uploads",photo:null,src:"uploads/" + v.id}));
  return [...uploads, ...demos];
}
function averageFor(friend) {
  let total=0, count=0;
  for (const kind of ["clips","photos","uploads"]) {
    if (kind === "uploads") {
      for (const v of sharedState.videos.filter(v=>v.friend===friend)) {
        const score=scoreFor(friend,kind,v.id); if(score!==null){total+=score;count++}
      }
    } else for(let i=0;i<3;i++){total+=scoreFor(friend,kind,i);count++}
  }
  return count ? total/count : 0;
}
function formatScore(value) { return value.toFixed(1).replace(".",","); }
function escapeText(value) {
  return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function requestApi(route, options) {
  const response = await fetch("api/" + route, options);
  if (!response.ok) {
    let message = "Ошибка запроса";
    try { message = (await response.json()).error || message; } catch {}
    throw new Error(message);
  }
  if (!(response.headers.get("content-type") || "").includes("application/json"))
    throw new Error("Сервер недоступен");
  return response.json();
}
async function syncState() {
  try {
    const next = await requestApi("state", {cache:"no-store"});
    const changed = JSON.stringify(next) !== JSON.stringify(sharedState);
    sharedState = next; connected = true; return changed;
  } catch { connected = false; return false; }
}
