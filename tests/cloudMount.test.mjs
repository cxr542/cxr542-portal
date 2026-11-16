import { afterEach, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';

// Minimal host DOM: React itself performs the mutation and layout-effect phases.
class Node {
 constructor(type,document,name=''){this.nodeType=type;this.ownerDocument=document;this.nodeName=name;this.tagName=name;this.namespaceURI='http://www.w3.org/1999/xhtml';this.childNodes=[];this.style={};this.attributes={};this.parentNode=null;this.value='';}
 appendChild(node){node.parentNode?.removeChild(node);this.childNodes.push(node);node.parentNode=this;return node;}
 insertBefore(node,before){node.parentNode?.removeChild(node);const index=this.childNodes.indexOf(before);this.childNodes.splice(index<0?this.childNodes.length:index,0,node);node.parentNode=this;return node;}
 removeChild(node){this.childNodes.splice(this.childNodes.indexOf(node),1);node.parentNode=null;return node;}
 get firstChild(){return this.childNodes[0]||null;}
 get lastChild(){return this.childNodes.at(-1)||null;}
 get textContent(){return this.nodeType===3?this.nodeValue||'':this.childNodes.map(node=>node.textContent).join('');}
 set textContent(value){this.childNodes=[];if(value){const text=new Node(3,this.ownerDocument);text.nodeValue=value;this.appendChild(text);}}
 setAttribute(key,value){this.attributes[key]=value;}
 removeAttribute(key){delete this.attributes[key];}
 addEventListener(){}
 removeEventListener(){}
 append(...nodes){nodes.forEach(node=>this.appendChild(node));}
}
let root;
afterEach(async()=>{if(root)await act(()=>root.unmount());root=undefined;vi.doUnmock('react-dom/client');vi.doUnmock('../src/App.jsx');vi.doUnmock('../src/cloud/bootstrap.js');vi.doUnmock('../src/cloud/client.js');vi.unstubAllGlobals();vi.resetModules();});
async function setup(options={}){
 const document={nodeType:9,addEventListener(){},removeEventListener(){},createElement(name){return new Node(1,this,name.toUpperCase());},createElementNS(_ns,name){return this.createElement(name);},createTextNode(text){const node=new Node(3,this);node.nodeValue=text;return node;}};
 document.documentElement=document.createElement('html');document.body=document.createElement('body');document.activeElement=document.body;
 const container=document.createElement('div');document.body.appendChild(container);document.getElementById=()=>container;
 vi.stubGlobal('document',document);vi.stubGlobal('window',{document,HTMLIFrameElement:class{},HTMLElement:Node});vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 let resolve,reject;const ready=new Promise((done,fail)=>{resolve=done;reject=fail;});let loadingVisible=true;
 const finishStartup=vi.fn(()=>{loadingVisible=false;});
 const reload=vi.fn();vi.stubGlobal('location',{reload});
 vi.doMock('../src/cloud/bootstrap.js',()=>({ready,finishStartup}));vi.doMock('../src/cloud/client.js',()=>({externalConnectionsAllowed:options.external!==false}));vi.doMock('../src/App.jsx',()=>({default:options.App||(()=>createElement('main',null,'Synthetic home'))}));
 vi.doMock('react-dom/client',async()=>{const actual=await vi.importActual('react-dom/client');return {...actual,createRoot(node,config){if(options.createRootError)throw options.createRootError;root=actual.createRoot(node,config);return root;}};});
 await act(async()=>{await import('../src/main.jsx');});
 return {document,container,finishStartup,reload,loadingVisible:()=>loadingVisible,start:async()=>{if(options.uncaught){vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',false);resolve();await ready;}else await act(async()=>{resolve();await ready;});},fail: error=>act(async()=>{reject(error);await ready.catch(()=>{});})};
}
it('keeps startup coverage until the real React DOM commit contains the initial home',async()=>{
 const app=await setup();const {container,finishStartup}=app;
 const finish=finishStartup.getMockImplementation();
 finishStartup.mockImplementation(()=>{expect(container.textContent).toBe('Synthetic home');finish();});
 expect(app.loadingVisible()).toBe(true);expect(container.textContent).toBe('');expect(finishStartup).not.toHaveBeenCalled();
 await app.start();
 expect(container.textContent).toBe('Synthetic home');expect(app.loadingVisible()).toBe(false);expect(finishStartup).toHaveBeenCalled();
});
it.each(['createRoot','render'])('replaces loading with usable retry guidance when %s fails',async failure=>{
 const error=new Error('Synthetic mount failure');
 const app=await setup(failure==='createRoot'?{createRootError:error}:{uncaught:true,App:()=>{throw error;}});
 const report=vi.spyOn(console,'error').mockImplementation(()=>{});
 try {
  await app.start();
  await vi.waitFor(()=>expect(app.loadingVisible()).toBe(false));
  expect(app.loadingVisible()).toBe(false);
  const alert=app.document.body.childNodes.find(node=>node.attributes.role==='alert');
  expect(alert).toBeDefined();expect(alert.textContent).toContain('다시');
  const retry=alert.childNodes.find(node=>node.tagName==='BUTTON');
  retry.onclick();expect(app.reload).toHaveBeenCalledTimes(1);
  expect(report).toHaveBeenCalledWith(expect.any(String),error);
 } finally {report.mockRestore();}
});
it('mounts the blocked Preview screen without rendering App',async()=>{
 const App=vi.fn(()=>{throw new Error('Preview must not render App');});
 const app=await setup({external:false,App});await app.start();
 expect(app.container.textContent).toContain('외부 연결이 중지된 검증 화면');expect(App).not.toHaveBeenCalled();expect(app.loadingVisible()).toBe(false);
});
it('leaves bootstrap failure guidance to bootstrap without adding a mount failure panel',async()=>{
 const app=await setup();const error=new Error('Synthetic bootstrap failure');
 const guidance=app.document.createElement('section');guidance.textContent='Connection retry';app.document.body.appendChild(guidance);
 const report=vi.spyOn(console,'error').mockImplementation(()=>{});
 try {
  await app.fail(error);
  expect(app.document.body.textContent).toBe('Connection retry');expect(app.finishStartup).not.toHaveBeenCalled();
  expect(report).toHaveBeenCalledWith('포털 초기 연결 실패',error);
 } finally {report.mockRestore();}
});
