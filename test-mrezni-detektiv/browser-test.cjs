const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
(async()=>{
const server=http.createServer((req,res)=>{const file=req.url==='/nastavnicka.html'?'nastavnicka.html':'ucenicka.html';res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(__dirname+'/'+file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch();
fs.mkdirSync('test-results',{recursive:true});
try {
for(const width of [390,768,1280]) for(const file of ['ucenicka','nastavnicka']){
const page=await browser.newPage({viewport:{width,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:'+server.address().port+'/'+file+'.html');
if(file==='ucenicka'){await page.locator('#name').fill('Testni učenik');await page.locator('button[onclick="start()"]').click();assert.equal(await page.locator('.nav button:disabled').count(),9);}
if(file==='nastavnicka') await page.getByRole('button',{name:'Otvori nastavnički pregled'}).click();
assert.equal(await page.locator('.nav button').count(),10);
if(file==='nastavnicka')for(let i=0;i<10;i++){await page.locator('.nav button').nth(i).click();await page.screenshot({path:'test-results/'+file+'-'+width+'-'+i+'.png',fullPage:true});}
else {
const click=async selector=>page.locator(selector).click();
const port=async (svg,idx)=>page.locator(svg+' g[role="button"]').nth(idx).press('Enter');
for(let i=0;i<10;i++){
assert.equal(await page.evaluate(()=>s.i),i);
const data=await page.evaluate(i=>({pairs:typeof MATCH[i]==='undefined'?0:MATCH[i][1].length,questions:M[i][4].map((q,j)=>({c:q.c,creative:CRE[i+':'+j]||null})),max:M[i][1]}),i);
if(data.pairs){for(let j=0;j<data.pairs;j++){await click('#ml'+j);await click('#mr'+j);}}
else await click('button[onclick="practice('+i+','+data.questions[0].c+')"]');
await click('#unlock');
if(i===5){for(const [a,b] of [[0,3],[1,4],[2,5],[6,7],[8,9]]){if(a===0){const p=page.locator('#labsvg g[role="button"]');await page.locator('#labsvg').scrollIntoViewIfNeeded();const x=await p.nth(a).boundingBox(),y=await p.nth(b).boundingBox();await page.mouse.move(x.x+x.width/2,x.y+x.height/2);await page.mouse.down();await page.mouse.move(y.x+y.width/2,y.y+y.height/2,{steps:12});await page.mouse.up();if(await page.evaluate(()=>s.links.length)!==1){console.error('DRAG FAILED',await page.locator('#labstatus').innerText());await page.screenshot({path:'test-results/drag-failure-'+width+'.png',fullPage:true});await page.evaluate(()=>{labSelected=null;labPointer=null;labDraw()});await port('#labsvg',a);await port('#labsvg',b);}assert.equal(await page.evaluate(()=>s.links.length),1);}else{await port('#labsvg',a);await port('#labsvg',b);}}await click('#labtest');assert.ok(await page.locator('#labsvg animateMotion').count());await page.waitForFunction(()=>s.labTested);}
if(i===6){for(const v of [1,10,11,20,2]){await page.locator('#btrange').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},v);assert.equal(await page.locator('#btmeters').innerText(),v+' m');assert.ok((await page.locator('#btstatus').innerText()).includes(v<=10?'VEZA RADI':'VEZA PREKINUTA'));}await click('button[onclick="wifiTry(\'test\',1)"]');await click('#wifiConfirm');}
if(i===7)await click('button[onclick="special(\'ip\',1)"]');
if(i===9){await port('#repairSvg',1);await port('#repairSvg',3);await click('button[onclick="repairTest()"]');await click('#repairNext');await click('button[onclick="repairSet(\'remove\')"]');await port('#repairSvg',6);await click('button[onclick="repairSet(\'wire\')"]');await port('#repairSvg',4);await port('#repairSvg',5);await port('#repairSvg',6);await port('#repairSvg',7);await click('button[onclick="repairTest()"]');}
for(const [j,q] of data.questions.entries()){
if(q.creative){for(const k of q.creative[3])await click('button[onclick="creativePick('+i+','+j+','+k+')"]');await click('button[onclick="creativeCheck('+i+','+j+')"]');}
else {await click('button[onclick="answer('+j+','+(q.c===0?1:0)+')"]').catch(()=>{});await click('button[onclick="answer('+j+','+q.c+')"]');}
}
assert.equal(await page.evaluate(i=>points(i),i),data.max);
assert.equal(await page.evaluate(i=>done(i),i),true);console.log('MISSION PASS',width,i+1,await page.evaluate(()=>total()));
await page.screenshot({path:'test-results/'+file+'-'+width+'-'+i+'.png',fullPage:true});
await click('#repairFinish');
}
assert.equal(await page.evaluate(()=>total()),500);
await page.reload();await page.locator('#name').fill('Testni učenik');await click('button[onclick="start()"]');assert.equal(await page.evaluate(()=>total()),500);
}
assert.deepEqual(errors,[]);await page.close();
console.log('PASS '+file+' '+width);
}
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
