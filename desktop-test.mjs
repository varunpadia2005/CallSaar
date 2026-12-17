import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
 const page=await browser.newPage();
 const origin=process.env.CALLSAAR_TEST_URL||"http://127.0.0.1:3010";
 await page.route("**/api/account",r=>r.fulfill({json:{user:{name:"test",id:"test"}}}));
 let windows=null, launches=0;
 await page.route("**/api/windows",r=>{
   assert.equal(r.request().method(),"POST");
   assert.equal(r.request().headers()["x-owner"],"test");
   if(++launches===1){
     windows={recording:false};
     return r.fulfill({json:{open:false}});
   }
   return r.fulfill({status:503,json:{error:"Recorder offline"}});
 });
 await page.route("**/api/recordings**",r=>r.fulfill({json:{id:"test",state:"silent",windows}}));
 await page.goto(origin);
 await page.evaluate(()=>{
  let n=0;
  const stream=f=>{
    const ctx=new AudioContext(),osc=ctx.createOscillator(),sink=ctx.createMediaStreamDestination();
    osc.frequency.value=f;osc.connect(sink);osc.start();
    return sink.stream;
  };
  navigator.mediaDevices.getDisplayMedia=async options=>{
    window.choice=options.systemAudio;
    const canvas=document.createElement("canvas");
    const screen=canvas.captureStream().getVideoTracks()[0];
    screen.getSettings=()=>({displaySurface:"monitor"});
    return new MediaStream([screen,...(++n===1?[]:stream(490).getTracks())]);
  };
  navigator.mediaDevices.getUserMedia=async()=>stream(720);
 });
 page.setDefaultTimeout(6500);
 const click=name=>page.getByRole("button",{name}).click();
 await page.getByRole("button",{name:"Website tab"}).waitFor();
 const animated=()=>page.locator(".wave").evaluate(el=>el.getAnimations({subtree:true}).length>0);
 assert.equal(await animated(),false);
 await page.locator("section").first().screenshot({path:".next/ready-wave.png"});
 await click("WhatsApp Desktop");
 await page.getByText(/Switch to CallSaar/).waitFor();
 assert.equal(await page.evaluate(()=>window.choice),undefined);
 assert.equal(await animated(),false);
 windows={recording:true,seconds:9,peaks:[.4,0]};
 await page.getByText("Recording 00:09").waitFor();
 assert.equal(await animated(),true);
 await page.getByText("Quiet",{exact:true}).waitFor();
 await page.waitForTimeout(2100);
 await page.locator("section").first().screenshot({path:".next/live-wave.png"});
 windows=null;
 await page.getByText("Ready",{exact:true}).waitFor();
 assert.equal(await animated(),false);
 await click("WhatsApp Desktop");
 await click("Try browser system audio");
 await click("Everyone agrees");
 await page.getByText("No Windows audio detected.",{exact:false}).waitFor();
 assert.equal(await page.evaluate(()=>window.choice),"include");
 await click("Share again with system audio");
 await page.getByText("Audio detected from both sources.",{exact:true}).waitFor();
 await page.getByRole("meter",{name:"Windows audio"}).waitFor();
 await click("Stop recording");
 await page.getByText("Saved on this computer",{exact:true}).waitFor();
 const levels=await page.evaluate(async()=>{
    const raw=await fetch(document.querySelector("audio").src);
    const buf=await new AudioContext().decodeAudioData(await raw.arrayBuffer());
    const x=buf.getChannelData(0);
    return [490,720].map(f=>Math.hypot(...[Math.sin,Math.cos].map(fn=>x.reduce((s,v,i)=>s+v*fn(2*Math.PI*i*f/buf.sampleRate),0)/x.length)));
 });
 assert(levels.every(v=>v>.06));
 console.log("Desktop audio option, missing audio recovery, meters and playback passed",levels);
}finally{await browser.close()}
