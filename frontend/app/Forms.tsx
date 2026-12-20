import {request} from "../session";
"use client";
import {useState} from "react";
import {Plus,Paperclip,Trash2,SquarePen,X,Download} from "lucide-react";
import {Entry,Data,Project,Artifact,kinds,areas,platforms,priorities,statuses,versions,day,verified,stamp,Filters,empty} from "@/lib/core";
import {Modal,Select,Files,Logo,Priority,Status,CopyButton,exportFile} from "./UI";
export async function post(url:string,data:File|string){
 const r=await request(url,{method:"POST",headers:{"x-devdesk":"save","Content-Type":typeof data==="string"?"application/json":"application/octet-stream"},body:data});
 const obj:any=await r.json().catch(()=>null);
 if(!r.ok||!obj)throw Error(obj?.error||"Unable to save. Check the connection and try again.");
 return obj
}
export function blank(project:string,kind="Feature"):Entry{return {id:crypto.randomUUID(),rev:0,project,title:"",version:"",status:kind==="Bug"?"Open":["Log","Release","Install note"].includes(kind)?"Recorded":"Planned",area:"Core",kind,priority:"None",platform:"General",date:day(),notes:"",code:"",files:[]}}
type EditorProps={data:Data;initial:Entry;existing:boolean;close:()=>void;save:(e:Entry)=>Promise<void>};
export function Editor({data,initial,existing,close,save}:EditorProps){
 const [e,set]=useState(initial),[files,attach]=useState<File[]>([]),[working,wait]=useState(""),[err,warn]=useState(""),[code,toggle]=useState(!!initial.code);
 const patch=(v:Partial<Entry>)=>set(prev=>({...prev,...v}));
 const showCode=code||["Log","Install note"].includes(e.kind);
 async function submit(){
 if(!e.title.trim()||!e.date)return warn("Enter a title and date.");
 if(verified(e)&&!e.notes.trim()&&!e.code.trim()&&!files.length&&!e.files.length)return warn("Add evidence for a verified result.");
 if(files.length+e.files.length>10||files.some(f=>f.size===0||f.size>64*1024*1024))return warn("Choose up to 10 nonempty files. Maximum 64 MB each.");
 try{
 warn("");const uploaded:Artifact[]=[];
 for(const file of files){wait("Uploading…");uploaded.push(await post("/api/files?project="+e.project+"&name="+encodeURIComponent(file.name),file))}
 wait("Saving…");await save({...e,files:[...e.files,...uploaded]})
 }catch(x){warn((x as Error).message)}finally{wait("")}
 }
 return <Modal title={existing?"Edit update":"Add update"} close={()=>!working&&close()}><form onSubmit={ev=>{ev.preventDefault();submit()}}><fieldset className="formGrid" disabled={!!working}>
 <label>Project{existing?<div className="readOnly">{data.projects.find(p=>p.id===e.project)?.name}</div>:<Select name="Project" items={data.projects.map(p=>[p.id,p.name])} value={e.project} on={project=>patch({project,version:""})}/>}</label>
 <label>Update type<Select name="Update type" items={kinds} value={e.kind} on={kind=>patch({kind,status:blank(e.project,kind).status})}/></label>
 <label className="span">Title<input required autoFocus maxLength={180} placeholder="What changed or needs attention?" value={e.title} onChange={x=>patch({title:x.target.value})}/></label>
 <label>Area<Select name="Area" items={areas} value={e.area} on={area=>patch({area})}/></label>
 <label>Version<input maxLength={60} list="versions" placeholder="e.g. 1.15.0" value={e.version} onChange={x=>patch({version:x.target.value})}/><datalist id="versions">{versions(data.entries.filter(r=>r.project===e.project)).map(v=><option key={v}>{v}</option>)}</datalist></label>
 <label>Status<Select name="Status" items={statuses} value={e.status} on={status=>patch({status})}/></label>
 <label>Priority<Select name="Priority" items={priorities.map((key,i)=>[key,["P1 · Urgent","P2 · High","P3 · Normal","P4 · Low","None"][i]])} value={e.priority} on={priority=>patch({priority})}/></label>
 <label>Environment<Select name="Environment" items={platforms} value={e.platform} on={platform=>patch({platform})}/></label>
 <label>Date<input type="date" required value={e.date} onChange={x=>patch({date:x.target.value})}/></label>
 <label className="span">{verified(e)?"Notes & evidence":"Notes"}<textarea maxLength={32000} rows={3} value={e.notes} placeholder={verified(e)?"What passed, where and how was it checked?":"Add details, test results or next steps…"} onChange={x=>patch({notes:x.target.value})}/></label>
 {showCode&&<label className="span">Commands or log output<textarea rows={4} maxLength={62000} value={e.code} className="mono" placeholder="Omit passwords, keys and tokens." onChange={x=>patch({code:x.target.value})}/></label>}
 <div className="line span wrap"><label className="btn small"><Paperclip/> Attach files<input type="file" multiple className="sr" onChange={x=>{attach([...files,...Array.from(x.target.files||[])]);x.target.value=""}}/></label>{!showCode&&<button className="btn small" type="button" onClick={()=>toggle(true)}><Plus/>Add command or log</button>}</div>
 {[...e.files,...files].map((f,i)=><div className="attached span" key={i}><span>{f.name}</span><button className="icon" aria-label="Remove attachment" type="button" onClick={()=>i<e.files.length?patch({files:e.files.filter((_,j)=>i!==j)}):attach(files.filter((_,j)=>j!==i-e.files.length))}><X size={16}/></button></div>)}
 </fieldset>{err&&<p role="alert" className="error">{err}</p>}<footer><button className="btn" type="button" onClick={close} disabled={!!working}>Cancel</button><button className="btn primary" disabled={!!working}>{working||"Save update"}</button></footer></form></Modal>
}
export function Detail({e,p,close,edit,visit,save}:{e:Entry;p:Project;close:()=>void;edit:()=>void;visit:()=>void;save:(e:Entry)=>Promise<void>}){
 const [confirm,ask]=useState(false),[err,warn]=useState("");
 return <Modal title={e.kind+" details"} close={close}><div className="detail">
 <button className="line visit" onClick={visit}><Logo mini id={e.project}/>{p.name}</button><h2>{e.title}</h2>
 <div className="line wrap"><Status e={e}/><Priority e={e}/><span>{[e.area,e.version,e.platform,stamp(e.date,false,true)].filter(Boolean).join(" · ")}</span></div>
 {e.notes&&<p>{e.notes}</p>}{e.code&&<><div className="between"><h3>{e.kind==="Install note"?"Commands":"Commands & logs"}</h3><CopyButton value={e.code}/></div><pre>{e.code}</pre><button className="text" onClick={()=>exportFile(e.id+".txt",e.code)}><Download size={16}/>Save text</button></>}
 {e.files.length>0&&<><h3>Artifacts</h3><Files files={e.files}/></>}
 {!e.rev&&<div className="hint">Initial workspace entry · Priorities are suggested and editable.</div>}
 {confirm&&<p className="error">Remove this update and its file links from the tracker?</p>}{err&&<p className="error">{err}</p>}</div>
 <footer>{confirm?<><button className="btn" onClick={()=>ask(false)}>Cancel</button><button className="btn primary" onClick={async()=>{try{await save({...e,deleted:true})}catch(x){warn((x as Error).message)}}}>Delete update</button></>:<><button className="icon start danger" aria-label="Delete update" onClick={()=>ask(true)}><Trash2 size={18}/></button><button className="btn" onClick={close}>Close</button><button className="btn primary" onClick={edit}><SquarePen/> Edit update</button></>}</footer></Modal>
}
export function ProjectForm({value,projects,close,save}:{value?:Project;projects:Project[];close:()=>void;save:(p:Project)=>Promise<void>}){
 const [p,set]=useState<Project>(()=>value||{id:crypto.randomUUID(),name:"",about:"",utility:false,links:[],rev:0});
 const [busy,wait]=useState(false),[err,warn]=useState("");
 return <Modal title={value?"Project settings":"Add project"} close={close}><form onSubmit={async e=>{e.preventDefault();wait(true);try{await save(p)}catch(x){warn((x as Error).message)}finally{wait(false)}}}>
 <div className="formGrid"><label className="span">Name<input required maxLength={80} value={p.name} onChange={x=>set({...p,name:x.target.value})}/></label><label className="span">Description<textarea rows={3} value={p.about} maxLength={400} onChange={x=>set({...p,about:x.target.value})}/></label>
 <label className="check span"><input type="checkbox" checked={p.utility} onChange={()=>set({...p,utility:!p.utility})}/>Show under Utilities</label>
 <div className="span"><h3>Linked projects</h3><p className="hint">Add shortcuts from this project. Records and files stay separate.</p></div>
 {projects.filter(x=>x.id!==p.id).map(x=><label className="check" key={x.id}><input type="checkbox" checked={p.links.includes(x.id)} onChange={ev=>set({...p,links:ev.target.checked?[...p.links,x.id]:p.links.filter(i=>i!==x.id)})}/>{x.name}</label>)}</div>
 {err&&<p className="error">{err}</p>}<footer><button className="btn" type="button" onClick={close}>Cancel</button><button className="btn primary" disabled={busy}>Save project</button></footer></form></Modal>
}
export function FilterForm({data,filters,pid,close,apply}:{data:Data;filters:Filters;pid:string;close:()=>void;apply:(f:Filters,p:string)=>void}){
 const [f,set]=useState(filters),[p,scope]=useState(pid);
 const fields:[keyof Filters,string,string[]][]=[["kind","Type",kinds],["area","Area",areas],["status","Status",statuses],["version","Version",versions(data.entries.filter(e=>!p||p===e.project))],["priority","Priority",priorities],["platform","Environment",platforms]];
 return <Modal title="Filter updates" close={close}><form onSubmit={ev=>{ev.preventDefault();apply(f,p)}}>
 <div className="formGrid"><label className="span">Project<Select name="Choose project" value={p} items={data.projects.map(x=>[x.id,x.name])} first="All projects" on={id=>{scope(id);set({...f,version:""})}}/></label>
 {fields.map(([key,label,items])=>(key==="kind"&&["Releases","Tests"].includes(f.mode))?null:<label key={key}>{label}<Select name={label} value={f[key]} items={items} first="Any" on={v=>set({...f,[key]:v})}/></label>)}
 <label>From<input type="date" value={f.from} max={f.to||undefined} onChange={e=>set({...f,from:e.target.value})}/></label>
 <label>To<input type="date" value={f.to} min={f.from||undefined} onChange={e=>set({...f,to:e.target.value})}/></label>
 </div><footer><button type="button" className="text start" onClick={()=>{set({...empty,mode:filters.mode});scope(pid)}}>Reset</button><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary">Apply filters</button></footer></form></Modal>
}
