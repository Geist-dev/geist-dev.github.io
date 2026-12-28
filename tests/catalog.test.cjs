const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { listRepos, renderCatalog } = require('../catalog.js');

const rows = n => Array.from({length:n}, (_,i)=>({name:'repo-'+String(i).padStart(3,'0'),stargazers_count:i,description:'description '+i}));
function fetchPages(records, requests, failPage) {
  return async url=>{
    const params = new URL(url).searchParams;
    assert.equal(params.get('per_page'),'100');
    const p = Number(params.get('page')); requests.push(p);
    return p === failPage ? {ok:false,status:403,json:async()=>({message:'rate limited'})} :
      {ok:true,json:async()=>records.slice((p-1)*100,p*100)};
  };
}
for (const n of [0,31,100,101,201]) {
  test('loads and sorts '+n+' records',async()=>{
    const requests=[];
    const result=await listRepos(fetchPages(rows(n),requests));
    assert.equal(result.length,n);
    assert.deepEqual(requests,Array.from({length:Math.floor(n/100)+1},(_,i)=>i+1));
    if(n) assert.equal(result[0].name,rows(n).at(-1).name);
  });
}
function mockDoc() {
  const make = tag => ({
    tag, children:[], style:{}, textContent:'', appendChild(item){this.children.push(item);},
    replaceChildren(...items){this.children=items;}
  });
  const list=make('list'), status=make('status');
  return {list,status,getElementById:id=>id==='project-list'?list:status,
    createElement:make,createDocumentFragment:()=>make('fragment'),
    createTextNode:text=>({tag:'text',textContent:text})};
}
test('first and second-page 403 or offline safely keep static links',async()=>{
  for (const fetcher of [fetchPages(rows(101),[],1),fetchPages(rows(101),[],2),async()=>{throw Error('offline');}]) {
    const doc=mockDoc();
    await renderCatalog(doc,fetcher);
    assert.equal(doc.list.children.length,0);
    assert.match(doc.status.textContent,/Не удалось/);
  }
  const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
  assert.match(html,/id="featured-projects"/);
  for(const name of ['prism-relay','agent-checkpoint-guard','pairing-lab','ink-register','penny-matrix'])
    assert.match(html,new RegExp('https://github.com/Geist-dev/'+name));
  assert.match(html,/https:\/\/github.com\/Geist-dev\?tab=repositories/);
});
test('untrusted description renders as text and repo URL uses expected owner',async()=>{
  const doc=mockDoc(), bad='<img src=x onerror=alert(1)>';
  await renderCatalog(doc,fetchPages([{name:'safe',stargazers_count:0,description:bad,html_url:'javascript:alert(1)'}],[]));
  const row=doc.list.children[0].children[0];
  assert.equal(row.children[0].children[0].href,'https://github.com/Geist-dev/safe');
  assert.equal(row.children[1].textContent,': '+bad);
  assert.match(doc.status.textContent,/1/);
});
test('malformed response fails closed',async()=>{
  await assert.rejects(listRepos(async()=>({ok:true,json:async()=>({message:'oops'})})));
  await assert.rejects(listRepos(fetchPages([{name:'../oops',stargazers_count:0,description:null}],[])));
});
