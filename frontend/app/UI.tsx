import {saveAttachment} from "../session";
"use client";
import {useState,useEffect,useRef,ReactNode} from "react";
import {Box,PanelsTopLeft,ScanFace,CloudDownload,SquareTerminal,HardDrive,ScanLine,Film,Video,Folder,CheckCircle2,Clock3,TriangleAlert,CalendarClock,FileCheck,Flag,ChevronDown,X,Copy,Check,FileArchive,Download,Activity,Bug,Layers,ClipboardList,Package,FlaskConical,Terminal,FileText,SearchX} from "lucide-react";
import {Entry,Artifact,Project,verified,short,stamp} from "@/lib/core";
const projectIcons:Record<string,[typeof Box,string]>={mm:[Box,"violet"],ui:[PanelsTopLeft,"blue"],po:[ScanFace,"pink"],dh:[CloudDownload,"mint"],wj:[SquareTerminal,"orange"],disk:[HardDrive,"blue"],is:[ScanLine,"violet"],cap:[Film,"orange"],mp:[Video,"mint"]};
export function Logo({id,mini=false}:{id:string;mini?:boolean}){
 const [I,c]=projectIcons[id]||[Folder,"blue"];
 return <i className={"logo "+c+(mini?" mini":"")}><I size={mini?16:20}/></i>
}
export function Status({e}:{e:Entry}){
 const s=e.status;
 const [I,c]=verified(e)?[CheckCircle2,"mint"]:s==="Planned"?[CalendarClock,"blue"]:["Open","Failed"].includes(s)?[TriangleAlert,"red"]:s==="Recorded"?[FileCheck,"grey"]:[Clock3,"orange"];
 return <span className={"pill "+c}><I size={14}/>{s}</span>
}
export function Priority({e}:{e:Entry}){return e.priority==="None"?null:<span className={"flag "+(e.priority==="P1"?"red":e.priority==="P2"?"orange":"blue")}><Flag size={13} fill="currentColor"/>{e.priority}</span>}
export function Select({name,value,items,on,first,cls=""}:{name:string;value:string;items:(string|[string,string])[];on:(v:string)=>void;first?:string;cls?:string}){
 return <span className={"select "+cls}><select aria-label={name} value={value} onChange={ev=>on(ev.target.value)}>{first&&<option value="">{first}</option>}{items.map(it=>{const [id,label]=typeof it==="string"?[it,it]:it;return <option key={id} value={id}>{label}</option>})}</select><ChevronDown size={15}/></span>
}
export function Modal({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current!;d.showModal();document.body.style.overflow="hidden";return()=>{d.close();document.body.style.overflow=""}},[]);
 return <dialog aria-label={title} className={wide?"wide":""} ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}><div className="dialog"><div className="dialogHead"><h2>{title}</h2><button className="icon" aria-label="Dismiss dialog" onClick={close}><X size={20}/></button></div>{children}</div></dialog>
}
export function CopyButton({value,label="Copy"}:{value:string;label?:string}){
 const [msg,set]=useState(label);
 return <button type="button" className="btn small" onClick={async()=>{try{await navigator.clipboard.writeText(value);set("Copied")}catch{const t=document.createElement("textarea");t.value=value;(document.querySelector("dialog")||document.body).appendChild(t);t.select();set(document.execCommand("copy")?"Copied":"Select to copy");t.remove()}setTimeout(()=>set(label),1800)}}>{msg==="Copied"?<Check/>:<Copy/>}{msg}</button>
}
export function exportFile(name:string,content:string){
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([content],{type:"text/plain;charset=UTF-8"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
export function Files({files}:{files:Artifact[]}){
 const [error,warn]=useState("");
 if(!files.length)return null;
 return <div className="files">{error&&<p className="error" role="alert">{error}</p>}{files.map((file,i)=><a key={i} onClick={async ev=>{ev.preventDefault();warn("");try{await saveAttachment(ev.currentTarget.getAttribute("href")!,file.name)}catch(e){warn((e as Error).message)}}} download={file.name} href={file.key?"/api/files?id="+file.key:"/artifacts/"+encodeURIComponent(file.name)} title={file.sha?"SHA-256 "+file.sha:file.name}><FileArchive size={21}/><span>{file.name}<small>{file.size>=1048576?(file.size/1048576).toFixed(2)+" MB":Math.ceil(file.size/1024)+" KB"}</small></span><Download size={17}/></a>)}</div>
}
export function Empty({title="No matching updates",children}:{title?:string;children?:ReactNode}){return <div className="empty"><SearchX size={28}/><strong>{title}</strong>{children}</div>}
export function Table({rows,projects,detail,brief=false}:{rows:Entry[];projects:Project[];detail:(e:Entry)=>void;brief?:boolean}){
 if(!rows.length)return <Empty/>;
 const icons:Record<string,typeof Bug>={Feature:Layers,Task:ClipboardList,Bug,Test:FlaskConical,Release:Package,Log:Terminal,"Install note":FileText};
 return <div className="tableWrap"><table><thead><tr>{["Update","Project","Version","Status","Date"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{rows.map(e=>{
 const p=projects.find(p=>p.id===e.project)!,I=icons[e.kind]||Activity;
 return <tr key={e.id} onClick={()=>detail(e)}><td><button className="cell" title={e.title}><I size={17} aria-label={e.kind}/><span>{e.title}</span></button>{!brief&&<small className="sub">{[e.kind,e.area,e.priority!=="None"?e.priority:"",e.platform!=="General"?e.platform:""].filter(Boolean).join(" · ")}</small>}</td><td><div className="cell"><Logo id={p.id} mini/><span>{short(p)}</span></div></td><td>{e.version?<code>{e.version}</code>:"—"}</td><td><Status e={e}/></td><td>{stamp(e.date,false,!brief)}</td></tr>
 })}</tbody></table></div>
}
export function Spark({values,days,id}:{values:number[];days:string[];id:string}){
 const top=Math.max(...values,1);
 const points=values.map((v,i)=>[1+104*i/(values.length-1),36-30*v/top]);
 const path=points.map(([x,y],i)=>i?'C'+(x-7)+' '+points[i-1][1]+' '+(x-6)+' '+y+' '+x+' '+y:'M'+x+' '+y).join(' ');
 return <svg viewBox="0 0 106 44" preserveAspectRatio="none" className="spark" role="img" aria-label={"Daily activity: "+values.join(", ")}><title>{days.map((d,i)=>stamp(d)+" · "+values[i]).join("\n")}</title><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".25"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs><path d={path+" L105 44 L1 44 Z"} fill={"url(#"+id+")"}/><path d={path} stroke="currentColor" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round"/></svg>
}
