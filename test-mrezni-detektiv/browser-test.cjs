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
assert.equal(await page.locator('.nav button').count(),10);
if(file==='nastavnicka')for(let i=0;i<10;i++){await page.locator('.nav button').nth(i).click();await page.screenshot({path:'test-results/'+file+'-'+width+'-'+i+'.png',fullPage:true});}
else await page.screenshot({path:'test-results/'+file+'-'+width+'.png',fullPage:true});
assert.deepEqual(errors,[]);await page.close();
console.log('PASS '+file+' '+width);
}
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
