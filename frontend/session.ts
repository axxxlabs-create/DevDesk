const storage = 'devdesk.local.1';
const incoming = new URLSearchParams(location.hash.slice(1)).get("unlock");
let key = incoming || "";
if(incoming) history.replaceState(null,"",location.pathname);
try { if(!key) key=sessionStorage.getItem(storage)||"" } catch {}
export function setKey(value:string){
 key=value;
 try{ if(value) sessionStorage.setItem(storage,value); else sessionStorage.removeItem(storage) }catch{}
}
export async function request(path:string, init:RequestInit={}){
 if(!path.startsWith('/')||path.startsWith('//')) throw new Error('Local paths only.');
 const headers=new Headers(init.headers);
 headers.set('Authorization','Bearer '+key);
 const r=await fetch(path,{...init,headers,redirect:'error',cache:'no-store'});
 if(r.status===401)throw new Error("Open a fresh link from devdesk.sh open to unlock this session.");
 if(r.ok && key) setKey(key);
 return r
}
export async function saveAttachment(path:string,name:string){
 const r=await request(path);
 if(!r.ok) throw Error("Unable to read this attachment. Run devdesk.sh check.");
 const a=document.createElement('a');
 a.download=name;
 a.href=URL.createObjectURL(await r.blob());
 a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
