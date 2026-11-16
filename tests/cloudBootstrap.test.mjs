import { afterEach, expect, it, vi } from 'vitest';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
async function setup(options={}){
 vi.resetModules();vi.useFakeTimers({toFake:['setTimeout','clearTimeout']});
 const panels=[];
 const element=()=>({children:[],attributes:{},textContent:'',removed:false,append(...items){this.children.push(...items);},setAttribute(key,value){this.attributes[key]=value;},addEventListener(){},remove(){this.removed=true;}});
 const panel=(title)=>{const item={title,gate:element(),panel:element(),status:element()};panels.push(item);return item;};
 const document={body:element(),createElement:element,getElementById:()=>options.staticPage?null:{},querySelectorAll:()=>[]};
 const cloud={settings:{getItem:()=>null},load:vi.fn(options.load||(async()=>{})),has:()=>options.migrate?false:true,list:()=>[{id:'retained'}],write:vi.fn(async()=>{})};
 const client={auth:{getSession:vi.fn(options.session||(async()=>({data:{session:{user:{id:'synthetic'},access_token:'synthetic-token'}}}))),onAuthStateChange:vi.fn()}};
 const fetcher=vi.fn(options.fetcher||(async()=>Response.json({items:[{id:'prompt'}],next_cursor:null})));
 const login=vi.fn(()=>{const screen=panel('포털에 로그인');return options.login.promise.then(session=>{screen.gate.remove();client.auth.getSession.mockResolvedValue({data:{session}});return session;});});
 const migration=vi.fn(()=>{const screen=panel('기존 기록 가져오기');return options.migrate.promise.then(()=>screen.gate.remove());});
 vi.stubGlobal('document',document);vi.stubGlobal('location',{pathname:options.pathname||'/',search:''});vi.stubGlobal('window',{parent:null,addEventListener(){}});vi.stubGlobal('BroadcastChannel',undefined);vi.stubGlobal('fetch',fetcher);
 for(const key of ['PortalCloud','PortalStorage','PortalPromptApi'])vi.stubGlobal(key,undefined);
 vi.spyOn(console,'warn').mockImplementation(()=>{});
 vi.doMock('../src/cloud/client.js',()=>({client,externalConnectionsAllowed:options.external!==false}));
 vi.doMock('../src/cloud/storage.js',()=>({createPortalStorage:()=>cloud}));
 vi.doMock('../src/cloud/access.js',()=>({accessPanel:panel,signIn:login,migrationPanel:migration}));
 const module=await import('../src/cloud/bootstrap.js');await tick();
 const nodes=node=>[node,...node.children.flatMap(nodes)];
 return {...module,panels,cloud,client,fetcher,login,migration,statuses:()=>nodes(document.body).filter(node=>node.attributes.role==='status'),active:()=>panels.filter(p=>!p.gate.removed)};
}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();vi.doUnmock('../src/cloud/client.js');vi.doUnmock('../src/cloud/storage.js');vi.doUnmock('../src/cloud/access.js');vi.resetModules();});
it('retains loading through required documents and optional prompts until React commit acknowledges startup',async()=>{
 const documents=deferred(),prompts=deferred();const app=await setup({load:()=>documents.promise,fetcher:()=>prompts.promise});
 expect(app.active().map(p=>p.title)).toEqual(['기록 불러오는 중']);expect(app.fetcher).not.toHaveBeenCalled();
 documents.resolve();await tick();expect(app.active().map(p=>p.title)).toEqual(['기록 불러오는 중']);
 prompts.resolve(Response.json({items:[{id:'kept'}],next_cursor:null}));expect(await app.ready).toBe(app.cloud);
 expect(app.active().map(p=>p.title)).toEqual(['기록 불러오는 중']);expect(globalThis.PortalPromptApi.snapshot()).toEqual([{id:'kept'}]);
 expect(JSON.parse(globalThis.PortalStorage.getItem('prompt-collection-prompts'))).toEqual([{id:'kept'}]);expect(globalThis.PortalCloud.list('idea-bank')).toEqual([{id:'retained'}]);
 app.finishStartup();app.finishStartup();expect(app.active()).toEqual([]);
});
it('home continues on prompt failure and does not advertise an empty successful cache',async()=>{
 const app=await setup({fetcher:async()=>{throw new Error('Synthetic offline');}});await app.ready;
 expect(globalThis.PortalStorage.getItem('prompt-collection-prompts')).toBeNull();expect(globalThis.PortalPromptApi.status()).toEqual({state:'error',hasSnapshot:false});
 expect(app.active()).toHaveLength(1);expect(app.statuses().filter(node=>node.textContent.includes('프롬프트'))).toHaveLength(1);app.finishStartup();expect(app.active()).toEqual([]);
});
it('the entire optional home list has a ten-second budget and late responses cannot pollute globals',async()=>{
 const response=deferred();const app=await setup({fetcher:()=>response.promise});let ready=false;app.ready.then(()=>{ready=true;});
 await vi.advanceTimersByTimeAsync(9999);expect(ready).toBe(false);expect(app.active()).toHaveLength(1);
 await vi.advanceTimersByTimeAsync(1);await app.ready;expect(ready).toBe(true);expect(app.fetcher.mock.calls[0][1].signal.aborted).toBe(true);
 expect(globalThis.PortalStorage.getItem('prompt-collection-prompts')).toBeNull();response.resolve(Response.json({items:[{id:'late'}],next_cursor:null}));await tick();
 expect(globalThis.PortalPromptApi.snapshot()).toEqual([]);expect(globalThis.PortalStorage.getItem('prompt-collection-prompts')).toBeNull();app.finishStartup();
});
it('the dedicated prompt page keeps its strict failure policy and no home timeout',async()=>{
 const response=deferred();const app=await setup({pathname:'/prompt-collection/index.html',fetcher:()=>response.promise});const ready=app.ready.catch(e=>e);
 await vi.advanceTimersByTimeAsync(20000);expect(app.active().map(p=>p.title)).toEqual(['기록 불러오는 중']);
 response.reject(new Error('Synthetic dedicated failure'));expect((await ready).message).toBe('Synthetic dedicated failure');expect(app.active().map(p=>p.title)).toEqual(['연결을 확인해 주세요']);
});
it('missing sessions show only the existing login panel then resume required loading',async()=>{
 const login=deferred();const app=await setup({session:async()=>({data:{session:null}}),login});expect(app.active().map(p=>p.title)).toEqual(['포털에 로그인']);expect(app.cloud.load).not.toHaveBeenCalled();
 login.resolve({user:{id:'synthetic'},access_token:'synthetic-token'});await app.ready;expect(app.active().map(p=>p.title)).toEqual(['기록 불러오는 중']);app.finishStartup();
});
it('required document failure replaces loading with reconnect guidance and does not fetch prompts',async()=>{
 const docs=deferred();const app=await setup({load:()=>docs.promise});const ready=app.ready.catch(e=>e);docs.reject(new Error('Synthetic document failure'));
 expect((await ready).message).toBe('Synthetic document failure');expect(app.active().map(p=>p.title)).toEqual(['연결을 확인해 주세요']);expect(app.fetcher).not.toHaveBeenCalled();
});
it('session failure replaces the initial panel without overlapping reconnect guidance',async()=>{
 const session=deferred();const app=await setup({session:()=>session.promise});const ready=app.ready.catch(e=>e);session.reject(new Error('Synthetic session failure'));await ready;expect(app.active().map(p=>p.title)).toEqual(['연결을 확인해 주세요']);
});
it('migration stays interactive without overlapping startup dialogs and loading resumes afterwards',async()=>{
 const migrate=deferred();const app=await setup({migrate});expect(app.active().map(p=>p.title)).toEqual(['기존 기록 가져오기']);migrate.resolve();await app.ready;expect(app.cloud.write).toHaveBeenCalledTimes(1);expect(app.active().map(p=>p.title)).toEqual(['포털 준비 중']);app.finishStartup();
});
it('standalone modules release loading without needing a React acknowledgement',async()=>{
 const app=await setup({staticPage:true,pathname:'/marathon-log/index.html'});await app.ready;expect(app.active()).toEqual([]);expect(app.fetcher).not.toHaveBeenCalled();
});
it('Preview initializes no cloud client, documents, login or prompt requests',async()=>{
 const app=await setup({external:false});expect(await app.ready).toBeNull();expect(app.active()).toEqual([]);expect(app.client.auth.getSession).not.toHaveBeenCalled();expect(app.cloud.load).not.toHaveBeenCalled();expect(app.fetcher).not.toHaveBeenCalled();
});
