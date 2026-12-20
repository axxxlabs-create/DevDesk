import {request,setKey} from "../session";
"use client";
import {useEffect,useRef,useState} from "react";
import {LayoutGrid,Activity,Bug,FlaskConical,Package,SquareTerminal,CalendarCheck2,PanelLeft,ChevronRight,ChevronDown,Search,Plus,CalendarDays,Settings,Settings2,SlidersHorizontal,Menu,X,LockKeyhole,Wrench,GitCompareArrows,Link2,CircleHelp,Download,RefreshCw,Archive} from "lucide-react";
import {Data,Entry,Project,Filters,empty,matches,bug,rank,recent,versions,short,day,stamp,statuses} from "@/lib/core";
import {Logo,Table,Modal,Files,Select,Empty,CopyButton,exportFile} from "./UI";
import {blank,post,Editor,Detail,FilterForm,ProjectForm} from "./Forms";
import {Dashboard,Compare,Daily} from "./Dashboard";
const nav:[string,typeof LayoutGrid][]=[["Overview",LayoutGrid],["Updates",Activity],["Bugs & issues",Bug],["Test results",FlaskConical],["Releases",Package],["Logs & installs",SquareTerminal],["Daily review",CalendarCheck2]];
const tabs=[...nav.slice(0,6).map(([key])=>key),"Artifacts","Priorities"];
const views=[...tabs,"Projects","Search"];
const modeFor=(page:string):string=>({"Bugs & issues":"Issues","Test results":"Tests","Releases":"Releases","Logs & installs":"Logs & installs","Artifacts":"Artifacts","Priorities":"Priorities"} as Record<string,string>)[page]||"";
const kindFor=(page:string)=>({"Bugs & issues":"Bug","Test results":"Test","Releases":"Release","Logs & installs":"Log","Artifacts":"Release","Priorities":"Task"} as Record<string,string>)[page]||"Feature";
export default function Desk({initial}:{initial:Data}){
 const [data,change]=useState(initial),[page,setPage]=useState("Overview"),[pid,scope]=useState(""),[f,filter]=useState<Filters>(empty);
 const [dialog,show]=useState(""),[target,select]=useState<Entry>(),[sidebar,slide]=useState(false),[utility,toggle]=useState(false),[collapsed,collapse]=useState(false);
 const [limit,more]=useState(30),[sort,order]=useState("date"),[toast,say]=useState("");
 const search=useRef<HTMLInputElement>(null);
 const projects=data.projects,entries=[...data.entries].sort(recent);
 const project=(id:string)=>projects.find(p=>p.id===id)!;
 const current=project(pid),rows=pid?entries.filter(e=>e.project===pid):entries;
 const overview=page==="Overview",isSearch=page==="Search",isRecords=["Releases","Artifacts","Logs & installs"].includes(page);
 const visible=rows.filter(e=>matches(e,f,project(e.project).name)).sort(sort==="priority"?rank:sort==="oldest"?(a,b)=>recent(b,a):isRecords?(a,b)=>recent(a,b)||b.version.localeCompare(a.version,"en",{numeric:true}):recent);
 const close=()=>show("");
 const updatePage=(view:string,p:string,next:Filters)=>{
  setPage(view);scope(p);filter(next);more(30);order(view==="Priorities"?"priority":"date");close();slide(false);if(project(p)?.utility)toggle(true);
 };
 const go=(view:string,p=pid,values:Partial<Filters>={},replace=false)=>{
  const next={...empty,mode:modeFor(view),...values};
  const path=new URLSearchParams({view,...(p?{project:p}:{}),...Object.fromEntries(Object.entries(next).filter(([,v])=>!!v))});
  const url="#"+path;if(location.hash!==url)history[replace?"replaceState":"pushState"](null,"",url);
  updatePage(view,p,next);if(!replace)window.scrollTo({top:0})
 };
 const visit=(id:string,area="")=>go(area?"Updates":"Overview",id,{area});
 const changeFilter=(v:Partial<Filters>)=>go(page,pid,{...f,...v},true);
 const detail=(e:Entry)=>{select(e);show("detail")};
 const restore=()=>{
  const h=new URLSearchParams(location.hash.slice(1));const v=h.get("view")||"Overview",id=h.get("project")||"";
  const nf={...empty,mode:modeFor(v)};
  for(const k of Object.keys(nf) as (keyof Filters)[])if(h.has(k))nf[k]=h.get(k)!;
  updatePage(views.includes(v)?v:"Overview",project(id)?id:"",nf);
 };
 useEffect(()=>{restore()},[]);
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(dialog)return;
   if(e.key==="Escape"){slide(false);if(isSearch)go("Overview");return}
   if(e.key==="/"&&!["INPUT","SELECT","TEXTAREA"].includes((e.target as HTMLElement).tagName)||e.key==="k"&&(e.metaKey||e.ctrlKey)){e.preventDefault();if(!isSearch)go("Search");search.current?.focus()}
  }
  window.addEventListener("keydown",key);window.addEventListener("popstate",restore);
  return ()=>{window.removeEventListener("keydown",key);window.removeEventListener("popstate",restore)}
 });
 useEffect(()=>{if(isSearch)search.current?.focus()},[isSearch]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>say(""),2600);return ()=>clearTimeout(t)},[toast]);
 async function refresh(){
  try{const r=await request("/api/desk",{cache:"no-store"});if(!r.ok)throw Error();const d=await r.json() as Data;change(d);say("Workspace refreshed")}catch{say("Could not refresh. Check your connection.")}
 }
 const save=async(e:Entry)=>{
  const next=await post("/api/desk",JSON.stringify({type:"entry",value:e})) as Entry;
  const rest=data.entries.filter(x=>x.id!==e.id);
  change({...data,entries:next.deleted?rest:[next,...rest]});close();say(next.deleted?"Update removed":"Update saved");
  if(!next.deleted&&(pid&&pid!==next.project||!overview&&!matches(next,f,project(next.project).name)))go("Updates",next.project)
 };
 const saveProject=async(p:Project)=>{
  const next=await post("/api/desk",JSON.stringify({type:"project",value:p})) as Project;
  change({...data,projects:project(p.id)?projects.map(x=>x.id===p.id?next:x):[...projects,next]});
  visit(p.id);if(next.utility)toggle(true);say("Project saved")
 };
 const add=<button className="btn primary" onClick={()=>{select(blank(pid||projects[0].id,kindFor(page)));show("new")}}><Plus/>Add update</button>;
 const compare=<button className="btn" aria-label="Compare releases" onClick={()=>show("compare")}><GitCompareArrows/><span>Compare<span className="long"> releases</span></span></button>;
 const navProject=(p:Project)=><button className={"navItem project "+(pid===p.id?"active":"")} title={p.name} key={p.id} onClick={()=>visit(p.id)}><Logo id={p.id} mini/><span>{short(p)}</span></button>;
 const count=entries.filter(bug).length;
 const chips=Object.entries(f).filter(([k,v])=>v&&!(isSearch&&k==="q")&&!(k==="mode"&&v===modeFor(page)));
 const title=current?.name||(overview?"Workspace overview":isSearch?"Search workspace":page);
 return <div className={"app"+(sidebar?" open":"")+(collapsed?" collapsed":"")}>
 {sidebar&&<button className="overlay" onClick={()=>slide(false)} aria-label="Close navigation"/>}
 <aside>
 <div className="brand"><button onClick={()=>visit("")}><img src="/favicon.svg" alt="" width="35" height="35"/>Devdesk</button><button className="icon mobile" aria-label="Dismiss navigation" onClick={()=>slide(false)}><X/></button></div>
 <nav><div className="navLabel">Workspace</div>
 {nav.map(([name,I])=><button className={"navItem "+(!pid&&page===name?"active":"")} key={name} onClick={()=>{if(name==="Daily review"){slide(false);show("review")}else go(name,"")}}><I size={19}/><span>{name}</span>{name==="Bugs & issues"&&count>0&&<b title="Open bugs">{count}</b>}</button>)}
 <div className="separator"/>
 <div className="navLabel"><button onClick={()=>go("Projects","")}>Projects</button><button className="icon tiny" aria-label="Add project" onClick={()=>{slide(false);show("newProject")}}><Plus size={17}/></button></div>
 {projects.filter(p=>!p.utility).map(navProject)}
 {projects.some(p=>p.utility)&&<><button className="navItem project" aria-expanded={utility} onClick={()=>toggle(!utility)}><i className="logo mini grey"><Wrench size={16}/></i><span>Utilities</span><ChevronDown size={16} className={utility?"flip":""}/></button>{utility&&<div className="utilities">{projects.filter(p=>p.utility).map(navProject)}</div>}</>}
 </nav>
 <button className="account" onClick={()=>{slide(false);show("settings")}}><span className="avatar">SA</span><span><strong>Sean Ax</strong><small>Local workspace</small></span><Settings size={18}/></button>
 </aside>
 <div className="content">
 <header><button className="icon desktop" aria-label="Toggle sidebar" onClick={()=>collapse(!collapsed)}><PanelLeft size={19}/></button><button className="icon mobile" aria-label="Open navigation" onClick={()=>slide(true)}><Menu size={21}/></button>
 <i className="divider"/><button className="crumb" onClick={()=>go(current?"Projects":"Overview","")}>{current?"Projects":"Workspace"}</button><ChevronRight className="faint" size={15}/><strong className="crumbEnd"><span className="wideName">{current?short(current):page}</span><span className="phoneName">{page}</span></strong>
 <div className={"searchbar "+(isSearch?"searching":"")}><Search size={17}/><input aria-label="Search workspace" ref={search} placeholder={current?"Search project…":"Search workspace…"} value={isSearch?f.q:""} onKeyDown={e=>{if(e.key==="Enter"&&!isSearch)go("Search")}} onChange={e=>{const q=e.target.value;if(!isSearch)go("Search",pid,{q});else changeFilter({q})}}/>{isSearch?<button aria-label="Exit search" onClick={()=>go("Overview")}><X size={16}/></button>:<kbd>/</kbd>}</div>
 <button className="icon" aria-label="Workspace guide" onClick={()=>show("help")}><CircleHelp size={20}/></button></header>
 <main><div className="heading"><div><h1>{title}</h1>{current?<p>{current.about}</p>:<div className="today"><CalendarDays size={16}/>{stamp(day(),true)}</div>}</div>
 <div className="actions">{current&&<button className="btn square" aria-label="Project settings" onClick={()=>show("project")}><Settings2/></button>}{page==="Projects"?<button className="btn primary" onClick={()=>show("newProject")}><Plus/>Add project</button>:<>{overview?<button className="btn" onClick={()=>show("review")}><CalendarCheck2/>Daily review</button>:page==="Releases"&&compare}{add}</>}</div></div>
 {current&&<>
 {!!current.links.length&&<div className="linked"><Link2 size={15}/>Linked {current.links.map(id=><button key={id} onClick={()=>visit(id)}>{project(id)?.name}</button>)}</div>}
 <div className="tabs">{tabs.map(t=><button key={t} className={page===t?"chosen":""} onClick={()=>go(t)}>{t}</button>)}</div>
 <Select name="Project view" cls="phoneTabs" items={isSearch?[...tabs,"Search"]:tabs} value={page} on={v=>go(v)}/>
 </>}
 {overview?<Dashboard key={pid} rows={rows} projects={projects} pid={pid} go={(v,mode,area)=>go(v,pid,{mode:mode||modeFor(v),area:area||""})} visit={visit} detail={detail} help={()=>show("help")}/>:
 page==="Projects"?<div className="grid">{projects.map(p=>{const list=entries.filter(e=>e.project===p.id),ver=versions(list.filter(e=>e.kind==="Release"))[0];return <button className="panel tile" key={p.id} onClick={()=>visit(p.id)}><div className="between"><Logo id={p.id}/>{ver&&<code>{ver}</code>}</div><h2>{p.name}</h2><p>{p.about}</p><small>{list.length} updates · {list.filter(bug).length} open bugs</small></button>})}</div>:<>
 <div className="toolbar">
 {!isSearch&&<div className="inlineSearch"><Search size={17}/><input placeholder="Search updates…" aria-label="Search updates" value={f.q} onChange={e=>changeFilter({q:e.target.value})}/></div>}
 <Select name="Filter by project" first="All projects" value={pid} items={projects.map(p=>[p.id,p.name])} on={id=>go(page,id,{...f,version:""})}/>
 <Select name="Filter by status" first="All statuses" value={f.status} items={statuses} on={status=>changeFilter({status})}/>
 <button className="btn" onClick={()=>show("filters")}><SlidersHorizontal/>Filters</button></div>
 <div className="chips">{chips.map(([k,v])=><button key={k} onClick={()=>changeFilter({[k]:k==="mode"?modeFor(page):""})}>{["from","to"].includes(k)?k+" "+v:v}<X size={14}/></button>)}{!!chips.length&&<button className="text" onClick={()=>go(page)}>Clear filters</button>}</div>
 <section className="panel"><div className="sectionHead"><h2>{isSearch?"Results":page}<span className="count">{visible.length}</span></h2><div className="line wrap">
 {page==="Releases"&&!pid&&<button className="text" onClick={()=>go("Artifacts")}>Artifacts</button>}{page==="Bugs & issues"&&<button className="text" onClick={()=>go("Priorities")}>Priorities</button>}
 <Select name="Sort updates" cls="compact" value={sort} items={[["date","Newest"],["oldest","Oldest"],["priority","Priority"]]} on={order}/></div></div>
 {!visible.length?<Empty><button className="text" onClick={()=>go("Updates")}>Show all updates</button></Empty>:isRecords?<div className="records">{visible.slice(0,limit).map(e=><article key={e.id}><button onClick={()=>detail(e)}><div className="line wrap"><Logo id={e.project} mini/>{short(project(e.project))} {e.version&&<code>{e.version}</code>}</div><h3>{e.title}</h3><small>{[e.kind,e.platform,stamp(e.date,false,true)].join(" · ")}</small><p>{e.notes}</p></button>{e.code&&<div className="command"><pre>{e.code}</pre><CopyButton value={e.code}/></div>}<Files files={e.files}/></article>)}</div>:<Table rows={visible.slice(0,limit)} projects={projects} detail={detail}/>}
 {visible.length>limit&&<button className="expand" onClick={()=>more(limit+30)}>Show more updates</button>}</section>
 </>}
 </main></div>
 {dialog==="detail"&&target&&<Detail e={target} p={project(target.project)} save={save} edit={()=>show("edit")} visit={()=>visit(target.project)} close={close}/>}
 {["new","edit"].includes(dialog)&&target&&<Editor initial={target} data={data} existing={dialog==="edit"} save={save} close={close}/>}
 {["project","newProject"].includes(dialog)&&<ProjectForm projects={projects} value={dialog==="project"?current:undefined} close={close} save={saveProject}/>}
 {dialog==="filters"&&<FilterForm data={data} filters={f} pid={pid} close={close} apply={(v,p)=>go(page,p,v)}/>}
 {dialog==="compare"&&<Compare projects={projects} entries={entries} pid={pid} close={close} detail={detail}/>}
 {dialog==="review"&&<Daily projects={projects} entries={entries} pid={pid} close={close} archive={(code,date,p)=>{select({...blank(p,"Log"),code,date,title:"Daily review · "+date});show("new")}}/>}
 {dialog==="settings"&&<Modal title="Workspace settings" close={close}><div className="detail"><h3 className="line"><LockKeyhole size={18}/>Local workspace</h3><p>Devdesk 1.0.0 · SQLite · Pacific time<br/>{projects.length} projects · {entries.length} updates</p><div className="line wrap"><button className="btn" onClick={()=>{close();refresh()}}><RefreshCw/>Refresh records</button><button className="btn" onClick={()=>exportFile("devdesk-"+day()+".json",JSON.stringify(data,null,2))}><Download/>Export JSON</button><button className="btn" onClick={()=>{setKey("");history.replaceState(null,"","/");location.reload()}}><LockKeyhole/>Lock tab</button></div><p className="hint">The export includes all records and file references. For a backup with uploaded files, run bash ~/Devdesk/devdesk.sh backup.</p><button className="text" onClick={()=>show("help")}>Workspace guide</button></div></Modal>}
 {dialog==="help"&&<Modal title="Workspace guide" close={close}><div className="detail guide"><h3>Project progress</h3><p>Percentages measure the share of tracked entries verified or resolved. Open bugs, incomplete features, work in progress and failed tests need review. Recorded entries are excluded. A dash means there is no tracked work.</p>
 <h3>Evidence and priorities</h3><p>Initial entries come from saved packages, test reports and development notes. A test covers the scope described in its notes. The suggested priorities run from P1 for urgent work to P4 for low priority. Edit the entry to change them.</p>
 <h3>Daily activity</h3><p>Cards show current totals. The small charts show matching records per day for nine days, or distinct projects with activity. Daily reviews use Pacific dates and each record’s current status.</p>
 <h3>Across devices</h3><p>Record each test run separately. Filter logs by Termux or Ubuntu to find commands. Project settings let you link another project without merging records. This local copy runs independently of the hosted site. Refresh records to see changes made in another tab. Use the backup and restore commands to move your local workspace.</p>
 <div className="line wrap">{compare}<button className="btn" onClick={()=>go("Artifacts")}><Archive/>Artifacts</button></div></div></Modal>}
 {toast&&<div role="status" className="toast">{toast}</div>}
 </div>
}
