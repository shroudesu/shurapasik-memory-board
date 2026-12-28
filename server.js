import http from "node:http";
import { createReadStream } from "node:fs";
import * as fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, "public");
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, "data"));
const uploadsDir = path.join(dataDir, "uploads");
const statePath = path.join(dataDir, "state.json");
const maxUpload = 100 * 1024 * 1024;
const types = {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",
  ".css":"text/css; charset=utf-8",".jpg":"image/jpeg",".png":"image/png",
  ".webm":"video/webm",".mp4":"video/mp4",".mov":"video/quicktime",".m4v":"video/mp4"};
const videoExt = new Set([".webm",".mp4",".mov",".m4v"]);
await fs.mkdir(uploadsDir, {recursive:true});
let state;
try { state = JSON.parse(await fs.readFile(statePath, "utf8")); }
catch (e) { if (e.code !== "ENOENT") throw e; state = {videos:[],scores:{}}; }
const catalog = JSON.parse(await fs.readFile(path.join(publicDir,"catalog.json"),"utf8"));
for (const item of catalog) if (!state.videos.some(v=>v.id===item.id)) state.videos.push(item);
let queue = Promise.resolve();
function update(fn) {
  const operation = queue.then(async () => {
    const next = structuredClone(state);
    await fn(next);
    await fs.writeFile(statePath + ".tmp", JSON.stringify(next, null, 2));
    await fs.rename(statePath + ".tmp", statePath);
    state = next;
  });
  queue = operation.catch(() => {});
  return operation;
}
function json(res, code, body) {
  res.writeHead(code, {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(body));
}
async function body(req, limit) {
  if (Number(req.headers["content-length"] || 0) > limit) throw Object.assign(new Error("Файл слишком большой"),{status:413});
  const chunks=[]; let size=0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error("Файл слишком большой"),{status:413});
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function publicState() {
  return {videos:state.videos.map(({id,friend,title,created,extension,youtubeId})=>({id,friend,title,created,extension,youtubeId})),scores:state.scores};
}
async function sendFile(req,res,file,contentType) {
  const stat=await fs.stat(file);
  if (!stat.isFile()) throw Object.assign(new Error("Не найдено"),{status:404});
  const range=req.headers.range;
  const headers={"Content-Type":contentType || types[path.extname(file)] || "application/octet-stream","Accept-Ranges":"bytes"};
  if (range) {
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1]&&!m[2])) {res.writeHead(416,{"Content-Range":"bytes */"+stat.size});res.end();return}
    let start=m[1]?Number(m[1]):Math.max(0,stat.size-Number(m[2]));
    let end=m[1]&&m[2]?Math.min(Number(m[2]),stat.size-1):stat.size-1;
    if (start>end || start>=stat.size) {res.writeHead(416,{"Content-Range":"bytes */"+stat.size});res.end();return}
    res.writeHead(206,{...headers,"Content-Range":"bytes "+start+"-"+end+"/"+stat.size,"Content-Length":end-start+1});
    if(req.method==="HEAD") res.end(); else createReadStream(file,{start,end}).pipe(res);
  } else {
    res.writeHead(200,{...headers,"Content-Length":stat.size});
    if(req.method==="HEAD") res.end(); else createReadStream(file).pipe(res);
  }
}
function validKey(key) {
  if (typeof key !== "string") return false;
  if (/^[0-3]-(clips|photos)-[0-2]$/.test(key)) return true;
  return state.videos.some(v=>key===v.friend+"-uploads-"+v.id);
}
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,"http://localhost");
    if(req.method==="GET" && url.pathname==="/api/state") return json(res,200,publicState());
    if(req.method==="POST" && url.pathname==="/api/ratings") {
      let input;
      try {input=JSON.parse((await body(req,4096)).toString("utf8"))} catch {return json(res,400,{error:"Некорректная оценка"})}
      if(!validKey(input.key)||!Number.isInteger(input.value)||input.value<1||input.value>5)
        return json(res,400,{error:"Некорректная оценка"});
      await update(s=>{s.scores[input.key]=input.value});
      return json(res,200,publicState());
    }
    if(req.method==="POST" && url.pathname==="/api/youtube") {
      let input;
      try {input=JSON.parse((await body(req,4096)).toString("utf8"))} catch {return json(res,400,{error:"Некорректная ссылка"})}
      const {friend,youtubeId}=input || {};
      if(!Number.isInteger(friend)||friend<0||friend>3||typeof youtubeId!=="string"||!/^[A-Za-z0-9_-]{11}$/.test(youtubeId))
        return json(res,400,{error:"Некорректная ссылка YouTube"});
      const title=typeof input.title==="string" ? input.title.trim().slice(0,100) : "";
      try {
        await update(s=>{
          if(s.videos.some(v=>v.friend===friend&&v.youtubeId===youtubeId))
            throw Object.assign(new Error("Этот клип уже добавлен"),{status:409});
          s.videos.push({id:randomUUID(),friend,title:title||"Клип YouTube",created:Date.now(),youtubeId});
        });
      } catch(e) {if(e.status===409)return json(res,409,{error:e.message});throw e}
      return json(res,201,publicState());
    }
    if(req.method==="POST" && url.pathname==="/api/videos") {
      const bytes=await body(req,maxUpload+65536);
      let form;
      try {form=await new Response(bytes,{headers:{"Content-Type":req.headers["content-type"]||""}}).formData()}
      catch {return json(res,400,{error:"Не удалось прочитать файл"})}
      const friend=Number(form.get("friend")), file=form.get("file");
      if(form.get("friend")===null||!Number.isInteger(friend)||friend<0||friend>3||!file||typeof file.arrayBuffer!=="function")
        return json(res,400,{error:"Выбери друга и видео"});
      const extension=path.extname(file.name).toLowerCase();
      if(!videoExt.has(extension)||file.size===0||file.size>maxUpload)
        return json(res,400,{error:"Нужен MP4, WebM, MOV или M4V до 100 МБ"});
      const id=randomUUID(), title=path.basename(file.name,extension).slice(0,100)||"Видео";
      const item={id,friend,title,created:Date.now(),extension};
      const filePath=path.join(uploadsDir,id+extension);
      await fs.writeFile(filePath,Buffer.from(await file.arrayBuffer()));
      try {await update(s=>{s.videos.push(item)})}
      catch(e) {await fs.unlink(filePath).catch(()=>{});throw e}
      return json(res,201,publicState());
    }
    if(req.method==="GET"||req.method==="HEAD") {
      if(url.pathname.startsWith("/uploads/")) {
        const id=url.pathname.slice("/uploads/".length);
        const item=state.videos.find(v=>v.id===id);
        if(!item||!item.extension) return json(res,404,{error:"Видео не найдено"});
        return await sendFile(req,res,path.join(uploadsDir,item.id+item.extension),types[item.extension]);
      }
      let relative=decodeURIComponent(url.pathname).replace(/^\/+/,"") || "index.html";
      const file=path.resolve(publicDir,relative);
      if(!file.startsWith(publicDir+path.sep)) return json(res,404,{error:"Не найдено"});
      return await sendFile(req,res,file);
    }
    json(res,404,{error:"Не найдено"});
  } catch(e) {
    if(res.headersSent) {res.destroy();return}
    json(res,e.status || (e.code==="ENOENT"?404:500),{error:e.status?e.message:"Не удалось выполнить запрос"});
  }
});
server.listen(Number(process.env.PORT || 3000),"0.0.0.0",()=>console.log("Archive listening on port "+server.address().port));
