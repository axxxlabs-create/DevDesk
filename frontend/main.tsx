import {createRoot} from "react-dom/client";
import {useState,useEffect} from "react";
import Desk from "./app/Desk";
import type {Data} from "./lib/core";
import {request,setKey} from "./session";
import "./app/globals.css";
function Start(){
 const [data,show]=useState<Data>(),[message,say]=useState(""),[input,change]=useState("");
 async function load(){
  try{
   const r=await request('/api/desk');
   if(!r.ok)throw Error();
   show(await r.json())
  }catch{say("Use the private link printed by the launcher on this device.")}
 }
 useEffect(()=>{
  load();
  const unlock=()=>{
   const v=new URLSearchParams(location.hash.slice(1)).get("unlock");
   if(v){history.replaceState(null,"",location.pathname);setKey(v);load()}
  };
  window.addEventListener('hashchange',unlock);
  return ()=>window.removeEventListener('hashchange',unlock)
 },[]);
 if(data)return <Desk initial={data}/>;
 if(!message)return <p className="boot">Opening Devdesk…</p>;
 return <div className="gate"><section className="panel">
 <div className="line"><img src="/favicon.svg" width="32" alt=""/><h2>Devdesk</h2></div>
 <h1>Open your local workspace</h1>
 <p>{message}</p><pre>bash ~/Devdesk/devdesk.sh open</pre>
 <form onSubmit={e=>{e.preventDefault();const s=input.trim().split('#unlock=').pop()||"";
 if(!/^[a-zA-Z0-9_-]{40,80}$/.test(s))return say('Paste the whole private link printed by Devdesk.');
 setKey(s);change("");load()}}>
 <label>Private link or key<input type="password" autoComplete="off" value={input} required onChange={e=>change(e.target.value)}/></label>
 <button className="btn primary">Open workspace</button>
 </form></section></div>
}
createRoot(document.getElementById("root")!).render(<Start/>);
