'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:940}});
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    let denied=false;
    await page.route('https://api.github.com/users/Geist-dev/repos?**',async route=>{
      const p=Number(new URL(route.request().url()).searchParams.get('page'));
      const rows=Array.from({length:101},(_,i)=>({name:'repo-'+i,stargazers_count:i,description:i===100?'<img src=bad onerror=alert(1)>':'demo'})).slice((p-1)*100,p*100);
      await route.fulfill({status:denied?403:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(denied?{message:'rate limited'}:rows)});
    });
    // The existing site's media is unrelated to the catalog; do not load it.
    await page.route('**/music.mp3',r=>r.abort());
    await page.route('**/your-background.gif',r=>r.abort());
    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector('#project-status').textContent.includes('101'));
    assert.equal(await page.locator('#project-list > div').count(),101);
    assert.equal(await page.locator('#project-list a').first().textContent(),'repo-100');
    assert.equal(await page.locator('#project-list img').count(),0);
    denied=true;
    await page.setViewportSize({width:375,height:812});
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('#project-status').textContent.includes('Не удалось'));
    assert.equal(await page.locator('#project-list > div').count(),0);
    assert.equal(await page.locator('#featured-projects li').count(),5);
    for(const a of await page.locator('#featured-projects a').all()) assert.equal(await a.isVisible(),true);
    assert.equal(await page.getByText('Открыть полный список на GitHub').isVisible(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log('Chromium: 101 repos sorted, second page visible, hostile text inert; 403 mobile fallback, no page errors.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
