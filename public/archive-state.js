let sharedState = { videos: [], scores: {} };
let connected = false;
let catalog = [];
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
    .map(v => ({title:v.title,id:v.id,kind:"uploads",
      youtubeId:v.youtubeId || null,
      photo:v.youtubeId ? "https://i.ytimg.com/vi/" + v.youtubeId + "/mqdefault.jpg" : null,
      src:v.youtubeId ? null : "uploads/" + v.id}));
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
const previewKey = "shurapasik-archive-preview";
function readPreview() {
  let state;
  try { state=JSON.parse(localStorage.getItem(previewKey)) || {videos:[],scores:{}}; }
  catch { state={videos:[],scores:{}}; }
  for(const item of catalog) if(!state.videos.some(v=>v.id===item.id)) state.videos.push(item);
  return state;
}
function writePreview(state) {
  try { localStorage.setItem(previewKey,JSON.stringify(state)); }
  catch { throw new Error("Не удалось сохранить данные в браузере"); }
  return state;
}
function youtubeIdFromUrl(value) {
  let url;
  try { url=new URL(value); } catch { return null; }
  if(!["https:","http:"].includes(url.protocol)) return null;
  const host=url.hostname.toLowerCase(), parts=url.pathname.split("/").filter(Boolean);
  let id=null;
  if(host==="youtu.be") id=parts[0];
  if(["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com"].includes(host)) {
    if(parts[0]==="watch") id=url.searchParams.get("v");
    else if(["shorts","embed","live"].includes(parts[0])) id=parts[1];
  }
  if(["youtube-nocookie.com","www.youtube-nocookie.com"].includes(host)&&parts[0]==="embed") id=parts[1];
  return typeof id==="string" && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
async function requestApi(route, options) {
  if (!connected && ["youtube","ratings"].includes(route)) {
    const state=readPreview(), input=JSON.parse(options.body);
    if(route==="youtube") {
      if(state.videos.some(v=>v.friend===input.friend&&v.youtubeId===input.youtubeId))
        throw new Error("Этот клип уже добавлен");
      state.videos.push({id:globalThis.crypto?.randomUUID?.() || String(Date.now())+"-"+Math.random().toString(36).slice(2),
        friend:input.friend,title:input.title||"Клип YouTube",youtubeId:input.youtubeId,created:Date.now()});
    } else state.scores[input.key]=input.value;
    return writePreview(state);
  }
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
    const response=await fetch("api/state",{cache:"no-store"});
    if(!response.ok||!(response.headers.get("content-type")||"").includes("application/json")) throw new Error();
    const next=await response.json();
    const changed = JSON.stringify(next) !== JSON.stringify(sharedState);
    sharedState = next; connected = true; return changed;
  } catch {
    connected=false;
    try { catalog=await (await fetch("catalog.json",{cache:"no-cache"})).json(); } catch {}
    const next=readPreview(), changed=JSON.stringify(next)!==JSON.stringify(sharedState);
    sharedState=next; return changed;
  }
}
