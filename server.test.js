import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function start(dir) {
  const child=spawn(process.execPath,["server.js"],{env:{...process.env,PORT:"0",DATA_DIR:dir},stdio:["ignore","pipe","pipe"]});
  return new Promise((resolve,reject)=>{
    let output="";
    child.stdout.on("data",chunk=>{
      output+=chunk;
      const match=/port (\d+)/.exec(output);
      if(match) resolve({child,base:"http://127.0.0.1:"+match[1]});
    });
    child.on("error",reject);
    child.on("exit",code=>{if(code)reject(new Error("Server exited "+code))});
  });
}
async function stop(child) {
  if(child.exitCode!==null)return;
  await new Promise(resolve=>{child.once("exit",resolve);child.kill()});
}
test("shared upload and ratings persist",async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),"archive-test-"));
  let server=await start(dir);
  try {
    assert.equal((await fetch(server.base)).status,200);
    const form=new FormData();
    form.append("friend","0");
    form.append("file",new Blob([await fs.readFile("public/media/0-clip-0.webm")],{type:"video/webm"}),"sample.webm");
    let response=await fetch(server.base+"/api/videos",{method:"POST",body:form});
    assert.equal(response.status,201);
    let state=await response.json();
    assert.equal(state.videos.filter(v=>v.extension).length,1);
    const id=state.videos.find(v=>v.extension).id;
    response=await fetch(server.base+"/api/ratings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({key:"0-uploads-"+id,value:4})});
    assert.equal(response.status,200);
    response=await fetch(server.base+"/uploads/"+id,{headers:{Range:"bytes=0-15"}});
    assert.equal(response.status,206);
    assert.equal((await response.arrayBuffer()).byteLength,16);
    response=await fetch(server.base+"/api/youtube",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({friend:1,youtubeId:"dQw4w9WgXcQ",title:"Test clip"})});
    assert.equal(response.status,201);
    state=await response.json();
    assert.equal(state.videos.find(v=>v.youtubeId==="dQw4w9WgXcQ").friend,1);
    response=await fetch(server.base+"/api/youtube",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({friend:1,youtubeId:"dQw4w9WgXcQ"})});
    assert.equal(response.status,409);
    await stop(server.child);
    server=await start(dir);
    state=await (await fetch(server.base+"/api/state")).json();
    assert.equal(state.scores["0-uploads-"+id],4);
    assert.equal(state.videos.filter(v=>v.extension||v.youtubeId==="dQw4w9WgXcQ").length,2);
  } finally {
    await stop(server.child);
    const uploads=path.join(dir,"uploads");
    for(const name of await fs.readdir(uploads))await fs.unlink(path.join(uploads,name));
    await fs.rmdir(uploads);
    await fs.unlink(path.join(dir,"state.json")).catch(()=>{});
    await fs.rmdir(dir);
  }
});
