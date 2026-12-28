const params = new URLSearchParams(location.search);
const requested = params.get("friend");
const friend = requested === null ? -1 : Number(requested);
const validFriend = Number.isInteger(friend) && friend >= 0 && friend < people.length;
const $ = selector => document.querySelector(selector);
let type="clips", selectedKey="", busy=false;
const board=$("#main"), page=$("#friendPage");
const itemKey = item => item.kind + ":" + item.id;
function boardCards() {
  $("#photos").innerHTML=people.map((p,i)=>{
    const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("friend",i);
    return '<a class="photo p'+(i+1)+'" href="'+escapeText(url.href)+'" target="_blank" rel="noopener">' +
      '<i class="pin"></i><div class="image">'+portrait(p,i)+'</div><div class="caption">'+p[0]+
      '<span class="number">№ 0'+(i+1)+'</span></div><div class="subcap" data-average="'+i+'"></div></a>';
  }).join("");
  refreshAverages();
}
function refreshAverages() {
  document.querySelectorAll("[data-average]").forEach(el=>{
    const i=+el.dataset.average, count=3+sharedState.videos.filter(v=>v.friend===i).length;
    el.textContent="★ "+formatScore(averageFor(i))+" · "+count+" клипов · 3 фото";
  });
  if(validFriend) {
    $("#totalScore").textContent="★ "+formatScore(averageFor(friend));
    const count=3+sharedState.videos.filter(v=>v.friend===friend).length;
    $("#friendCount").textContent=count+" клипов · 3 фотографии";
  }
}
function currentItem() {
  const items=itemsFor(friend,type);
  return items.find(x=>itemKey(x)===selectedKey)||items[0];
}
function renderList() {
  const item=currentItem(); selectedKey=itemKey(item);
  $("#selectionTitle").textContent=type==="clips"?"Выбор клипа":"Выбор фото";
  $("#uploadArea").hidden=type!=="clips";
  $("#uploadButton").disabled=!connected||busy;
  $("#mediaList").innerHTML=itemsFor(friend,type).map(v=>{
    const key=itemKey(v), score=scoreFor(friend,v.kind,v.id);
    return '<button class="media-choice '+(key===selectedKey?"selected":"")+'" data-key="'+escapeText(key)+'" aria-pressed="'+(key===selectedKey)+'">' +
      '<div class="choice-image">'+(v.photo?'<img src="'+escapeText(v.photo)+'" alt="">':'<span class="placeholder">▧</span>')+
      (type==="clips"?'<span class="play-icon">▶</span>':"")+'</div><div><strong>'+escapeText(v.title)+'</strong><small>'+
      (score===null?"Без оценки":"★ "+score+" / 5")+'</small></div></button>';
  }).join("");
  $("#mediaList").querySelectorAll("button").forEach(b=>b.onclick=()=>{
    selectedKey=b.dataset.key;renderViewer();renderList();
  });
}
function renderStars(message="") {
  const item=currentItem(), score=scoreFor(friend,item.kind,item.id);
  $("#stars").innerHTML=[1,2,3,4,5].map(n=>
    '<button class="'+(n<=score?"filled":"")+'" data-score="'+n+'" aria-label="Оценка '+n+' из 5" aria-pressed="'+(n===score)+'" '+(!connected?"disabled":"")+'>★</button>'
  ).join("");
  $("#ratingStatus").textContent=message||(score===null?"Пока без оценки":score+" из 5");
  $("#stars").querySelectorAll("button").forEach(b=>b.onclick=async()=>{
    const key=keyFor(friend,item.kind,item.id), value=+b.dataset.score;
    $("#stars").querySelectorAll("button").forEach(x=>x.disabled=true);
    try {
      sharedState=await requestApi("ratings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key,value})});
      refreshAverages();renderList();renderStars("Оценка сохранена");
    } catch(e) {renderStars(e.message)}
  });
}
function renderViewer() {
  const item=currentItem(), player=$("#player");
  selectedKey=itemKey(item);
  $("#mediaTitle").textContent=item.title;
  $("#mediaKind").textContent=type==="clips"?"Видеоклип":"Фотография";
  player.replaceChildren();
  if(type==="clips") {
    const video=document.createElement("video");video.controls=true;video.playsInline=true;video.preload="metadata";
    if(item.photo) video.poster=item.photo;
    video.src=item.src;player.append(video);
  } else {
    const img=document.createElement("img");img.src=item.photo;img.alt=item.title;player.append(img);
  }
  renderStars();
}
function selectType(next) {
  type=next;selectedKey="";
  document.querySelectorAll("[data-type]").forEach(b=>{
    const active=b.dataset.type===type;b.classList.toggle("active",active);b.setAttribute("aria-selected",active);
  });
  renderList();renderViewer();
}
let seed=17;function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
let drops="";for(let i=0;i<95;i++){const x=970+random()*120,y=420+random()*155,r=random()*2.5+.4;drops+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>'}
$("#drops").innerHTML=drops;
$("#uploadButton").onclick=()=>$("#videoInput").click();
$("#videoInput").onchange=async e=>{
  const files=[...e.target.files];e.target.value="";
  if(!files.length||busy||!connected)return;
  busy=true;$("#uploadButton").disabled=true;
  let completed=0;
  try {
    for(const file of files) {
      if(!/\.(mp4|webm|mov|m4v)$/i.test(file.name)||file.size>100*1024*1024)
        throw new Error("Нужен MP4, WebM, MOV или M4V до 100 МБ");
      $("#uploadStatus").textContent="Загрузка "+(completed+1)+" / "+files.length+"…";
      const form=new FormData();form.append("friend",friend);form.append("file",file);
      sharedState=await requestApi("videos",{method:"POST",body:form});completed++;
    }
    selectedKey="";renderList();renderViewer();refreshAverages();
    $("#uploadStatus").textContent="Загружено: "+completed;
  } catch(err) {
    selectedKey="";renderList();renderViewer();refreshAverages();
    $("#uploadStatus").textContent="Загружено: "+completed+". "+err.message;
  } finally {busy=false;$("#uploadButton").disabled=!connected}
};
async function refresh() {
  const changed=await syncState();
  if(validFriend&&!busy&&changed){refreshAverages();renderList();renderStars()}
  if(!validFriend&&changed) refreshAverages();
  const banner=$("#modeBanner");
  banner.hidden=connected;
  banner.textContent=connected?"":"Демонстрация GitHub Pages. Общая загрузка и оценки доступны на серверной версии.";
  if(validFriend) $("#uploadButton").disabled=!connected||busy;
}
async function init() {
  board.hidden=validFriend;page.hidden=!validFriend;
  if(validFriend) {
    $("#friendName").textContent=people[friend][0];
    document.title=people[friend][0]+" — Начало другой жизни By shurapasik";
    document.querySelectorAll("[data-type]").forEach(b=>b.onclick=()=>selectType(b.dataset.type));
    selectType("clips");refreshAverages();
  } else boardCards();
  await refresh();
  if(validFriend){renderList();renderStars()}
}
window.addEventListener("focus",()=>{if(!busy)refresh()});
setInterval(()=>{if(!document.hidden&&!busy)refresh()},20000);
init();
