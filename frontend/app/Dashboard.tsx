"use client";
import {useState} from "react";
import {FolderKanban,Layers,CheckCircle2,Clock3,Bug,Info,ChevronRight,ChevronDown,Download} from "lucide-react";
import {Entry,Project,day,short,areas,bug,verified,planned,priority,rank,review,versions,platforms,matches,empty} from "@/lib/core";
import {Logo,Spark,Priority,Status,Empty,Select,Table,Modal,Files,CopyButton,exportFile} from "./UI";
export function Dashboard({rows,projects,pid,go,visit,detail,help}:{rows:Entry[];projects:Project[];pid:string;go:(page:string,mode?:string,area?:string)=>void;visit:(id:string,area?:string)=>void;detail:(e:Entry)=>void;help:()=>void}){
 const [area,choose]=useState(""),[more,toggle]=useState(false);
 const proj=(id:string)=>projects.find(p=>p.id===id)!;
 const days=Array.from({length:9},(_,i)=>day(new Date(Date.now()+(i-8)*86400000)));
 const cards=[
 {label:pid?"Total updates":"Active projects",I:pid?Layers:FolderKanban,color:"violet",total:pid?rows.length:projects.length,fn:(r:Entry[])=>pid?r.length:new Set(r.map(x=>x.project)).size,action:()=>go(pid?"Updates":"Projects")},
 {label:"Verified updates",I:CheckCircle2,color:"mint",fn:(r:Entry[])=>r.filter(verified).length,action:()=>go("Updates","Verified work")},
 {label:"Open bugs",I:Bug,color:"red",fn:(r:Entry[])=>r.filter(bug).length,action:()=>go("Bugs & issues","Open bugs")},
 {label:"Planned work",I:Clock3,color:"blue",fn:(r:Entry[])=>r.filter(planned).length,action:()=>go("Updates","Planned work")}
 ];
 const ids=pid?areas:projects.filter(p=>more||!p.utility).map(p=>p.id);
 const u=projects.filter(p=>p.utility).length;
 const progress=ids.map(id=>({id,rs:rows.filter(e=>e.status!=="Recorded"&&(pid?e.area===id:e.project===id&&(!area||e.area===area)))})).filter(x=>!pid||x.rs.length||areas.slice(0,3).includes(x.id));
 const top=rows.filter(priority).sort(rank).slice(0,4);
 return <>
 <div className="cards">{cards.map(({I,label,fn,color,action,total})=><button className={"panel metric "+color} key={label} title="Daily activity over the last nine days" onClick={action}><div><i><I size={18}/></i>{label}</div><strong>{total??fn(rows)}</strong><Spark id={color} days={days} values={days.map(d=>fn(rows.filter(e=>e.date===d)))}/></button>)}</div>
 <div className="summary"><section className="panel progress">
 <div className="sectionHead"><h2>{pid?"Area progress":"Project progress"}<button className="info" aria-label="About progress" onClick={help}><Info size={15}/></button></h2>{pid?<button className="text" onClick={()=>go("Updates")}>All updates</button>:<Select cls="compact" name="Progress area" items={areas} first="All areas" value={area} on={choose}/>}</div>
 <div className="legend">{["Verified","Planned","Needs review"].map(t=><span key={t}><i/>{t}</span>)}</div>
 <div className="progressList">{progress.map(({id,rs})=>{
 const a=rs.filter(verified).length,b=rs.filter(planned).length,c=rs.length-a-b;
 const msg=a+" verified, "+b+" planned, "+c+" need review";
 return <button className="bar" key={id} title={(pid?id:proj(id).name)+" · "+msg} onClick={()=>pid?go("Updates","",id):visit(id,area)}><span className="name">{!pid&&<Logo id={id}/>}<span>{pid?id:short(proj(id))}</span></span><span role="img" aria-label={msg} className="track">{[a,b,c].map((n,i)=><i key={i} style={{display:n?"block":"none",flex:n}}/>)}</span><strong>{rs.length?Math.round(100*a/rs.length)+"%":"—"}</strong></button>})}</div>
 {!pid&&u>0&&<button className="expand" onClick={()=>toggle(!more)}>{more?"Hide utilities":"Show "+u+" utilities"}<ChevronDown className={more?"flip":""} size={15}/></button>}</section>
 <section className="panel queue"><div className="sectionHead"><h2>Top priorities</h2><button className="text" onClick={()=>go("Priorities")}>View all</button></div>
 <div className="queueList">{top.length?top.map(e=><button className="top" key={e.id} onClick={()=>detail(e)}><Priority e={e}/><span><strong>{e.title}</strong><small>{short(proj(e.project))}</small></span><ChevronRight size={16}/></button>):<Empty title="No open priorities"/>}</div></section></div>
 <section className="panel"><div className="sectionHead"><h2>Recent updates</h2><button className="text" onClick={()=>go("Updates")}>View all</button></div><Table rows={rows.slice(0,7)} projects={projects} detail={detail} brief/></section>
 </>
}
type Props={projects:Project[];entries:Entry[];pid:string;close:()=>void}
export function Compare({projects,entries,pid,close,detail}:Props&{detail:(e:Entry)=>void}){
 const [p,choose]=useState(pid||projects[0].id),[left,setL]=useState(""),[right,setR]=useState("");
 const items=entries.filter(e=>e.project===p&&e.version);
 const opts=versions(items.filter(e=>e.kind==="Release"));
 const a=left||opts[1],b=right||opts[0],groups=[a,b].map(v=>items.filter(e=>e.version===v));
 const diff=(fn:(r:Entry)=>boolean)=>{const n=groups[1].filter(fn).length-groups[0].filter(fn).length;return n>0?"+"+n:n};
 return <Modal title="Compare releases" close={close} wide><div className="pad"><label>Project<Select name="Comparison project" items={projects.map(x=>[x.id,x.name])} value={p} on={id=>{choose(id);setL("");setR("")}}/></label>
 {opts.length<2?<Empty title="This project needs two versioned releases"><p>Add a release entry for each version to compare.</p></Empty>:<>
 <div className="pair">{[a,b].map((v,i)=><label key={i}>{i?"Compare with":"Base release"}<Select name={i?"Compare with":"Base release"} items={opts} value={v} on={i?setR:setL}/></label>)}</div>
 {a===b?<p>Choose two different releases.</p>:<><div className="delta">Change in records · {diff(verified)} verified · {diff(bug)} open bugs · {diff(e=>e.kind==="Test")} test records · {diff(planned)} planned</div><div className="pair comparisons">{groups.map((rs,i)=><div key={i}><h3>{i?b:a}</h3><small>{rs.filter(verified).length} verified · {rs.filter(bug).length} open bugs · {rs.filter(planned).length} planned</small>{rs.map(e=><article key={e.id}><button onClick={()=>detail(e)}><strong>{e.title}</strong><Status e={e}/></button><p>{e.notes}</p><Files files={e.files}/></article>)}</div>)}</div></>}</>}
 </div></Modal>
}
export function Daily({projects,entries,pid,close,archive}:Props&{archive:(text:string,date:string,p:string)=>void}){
 const [p,choose]=useState(pid),[date,set]=useState(day()),[env,platform]=useState(""),[full,toggle]=useState(false);
 const value=date?review(date,p?projects.filter(x=>p===x.id):projects,entries,env,full):"";
 return <Modal title="Daily review" close={close} wide><div className="pad">
 <div className="reviewForm"><label>Project<Select name="Review project" first="All projects" items={projects.map(x=>[x.id,x.name])} on={choose} value={p}/></label><label>Environment<Select name="Review environment" items={platforms.slice(0,2).concat("Linux")} first="All environments" value={env} on={platform}/></label><label>Date<input type="date" value={date} onChange={e=>set(e.target.value)}/></label></div>
 <p className="hint">Pacific time. Open work carries forward using each record’s current status.</p><label className="check"><input type="checkbox" checked={full} onChange={e=>toggle(e.target.checked)}/>Include all entries and evidence</label>
 <div className="reviewText">{value.split("\n").map((s,i)=>s.startsWith("# ")?<h2 key={i}>{s.slice(2)}</h2>:s.startsWith("## ")?<h3 key={i}>{s.slice(3)}</h3>:s.startsWith("### ")?<h4 key={i}>{s.slice(4)}</h4>:s&&<p key={i}>{s.replace(/^- /,"• ")}</p>)}</div></div>
 <footer>{p&&<button className="text start" disabled={!date} onClick={()=>archive(value,date,p)}>Save as log</button>}<CopyButton value={value} label="Copy review"/><button className="btn primary" disabled={!date} onClick={()=>exportFile("review-"+(p||"all")+"-"+date+".md",value)}><Download/>Download .md</button></footer></Modal>
}
