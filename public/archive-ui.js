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
      '<i class="pin"></i><div class="image">'+(profileOverrides[i]
        ? '<img src="'+profileOverrides[i].avatar+'" alt="'+escapeText(p[0])+'">'
        : portrait(p,i))+'</div><div class="caption">'+p[0]+
      '<span class="number">№ 0'+(i+1)+'</span></div><div class="subcap" data-average="'+i+'"></div></a>';
  }).join("");
  refreshAverages();
}
function refreshAverages() {
  document.querySelectorAll("[data-average]").forEach(el=>{
    const i=+el.dataset.average;
    el.textContent=formatScore(averageFor(i))+" · "+itemsFor(i,"clips").length+" клипов · "+itemsFor(i,"photos").length+" фото";
  });
  if(validFriend) {
    $("#totalScore").textContent=formatScore(averageFor(friend));
    $("#friendCount").textContent=itemsFor(friend,"clips").length+" клипов · "+itemsFor(friend,"photos").length+" фото";
  }
}
function currentItem() {
  const items=itemsFor(friend,type);
  return items.find(x=>itemKey(x)===selectedKey)||items[0];
}
function renderList() {
  const item=currentItem(); selectedKey=item ? itemKey(item) : "";
  $("#selectionTitle").textContent=type==="clips"?"Выбор клипа":"Выбор фото";
  $("#youtubeForm").hidden=type!=="clips";
  $("#uploadButton").disabled=busy;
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
  const item=currentItem();
  if(!item){$("#stars").replaceChildren();$("#ratingStatus").textContent="";return}
  const score=scoreFor(friend,item.kind,item.id);
  $("#stars").innerHTML=[1,2,3,4,5].map(n=>
    '<button class="'+(n<=score?"filled":"")+'" data-score="'+n+'" aria-label="Оценка '+n+' из 5" aria-pressed="'+(n===score)+'">★</button>'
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
  if(!item){
    selectedKey="";
    $("#mediaTitle").textContent=type==="photos"?"Пока нет фотографий":"Пока нет клипов";
    $("#mediaKind").textContent="";
    player.replaceChildren();
    const empty=document.createElement("p");empty.textContent="Материалы ещё не добавлены";player.append(empty);
    renderStars();return;
  }
  selectedKey=itemKey(item);
  $("#mediaTitle").textContent=item.title;
  $("#mediaKind").textContent=type==="clips"?"Видеоклип":"Фотография";
  player.replaceChildren();
  if(item.youtubeId) {
    const frame=document.createElement("iframe");
    frame.src="https://www.youtube-nocookie.com/embed/"+item.youtubeId;
    frame.title=item.title;
    frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.allowFullscreen=true;
    frame.referrerPolicy="strict-origin-when-cross-origin";
    player.append(frame);
  } else if(type==="clips") {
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
$("#youtubeForm").onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const youtubeId=youtubeIdFromUrl($("#youtubeUrl").value.trim());
  if(!youtubeId){$("#uploadStatus").textContent="Вставь корректную ссылку YouTube.";return}
  busy=true;$("#uploadButton").disabled=true;
  try {
    const title=$("#youtubeTitle").value.trim()||"Клип YouTube";
    sharedState=await requestApi("youtube",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({friend,youtubeId,title})});
    const added=sharedState.videos.find(v=>v.friend===friend&&v.youtubeId===youtubeId);
    selectedKey=added?itemKey({kind:"uploads",id:added.id}):"";
    renderList();renderViewer();refreshAverages();
    $("#youtubeForm").reset();
    $("#uploadStatus").textContent=connected?"Клип добавлен":"Клип сохранён в этом браузере";
  } catch(err) {
    $("#uploadStatus").textContent=err.message;
  } finally {busy=false;$("#uploadButton").disabled=false}
};
async function refresh() {
  const changed=await syncState();
  if(validFriend&&!busy&&changed){
    refreshAverages();const previous=selectedKey;renderList();
    if(!previous||previous!==selectedKey)renderViewer();else renderStars();
  }
  if(!validFriend&&changed) refreshAverages();
  const banner=$("#modeBanner");
  banner.hidden=connected;
  banner.textContent=connected?"":"Режим предпросмотра. Ссылки и оценки сохраняются только в этом браузере.";
  if(validFriend) $("#uploadButton").disabled=busy;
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
window.addEventListener("storage",()=>{if(!busy)refresh()});
setInterval(()=>{if(!document.hidden&&!busy)refresh()},20000);
init();
