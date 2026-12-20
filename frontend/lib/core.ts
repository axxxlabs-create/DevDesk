export const kinds=["Feature","Task","Bug","Test","Release","Log","Install note"];
export const areas=["CMS","Dashboard","Gallery","Core","Installation","Other"];
export const statuses=["Planned","In progress","In review","Verified","Open","Incomplete","Failed","Resolved","Recorded"];
export const priorities=["P1","P2","P3","P4","None"];
export const platforms=["Termux","Ubuntu","Both","Linux","General"];
export type Artifact={name:string;size:number;key?:string;sha?:string};
export type Project={id:string;name:string;about:string;utility:boolean;links:string[];rev:number};
export type Entry={id:string;project:string;title:string;date:string;version:string;area:string;status:string;kind:string;priority:string;platform:string;files:Artifact[];code:string;notes:string;rev:number;modified?:number;deleted?:boolean};
export type Data={projects:Project[];entries:Entry[]};
export const empty={q:"",mode:"",area:"",status:"",version:"",priority:"",platform:"",kind:"",from:"",to:""};
export type Filters=typeof empty;
export const short=(p:Project)=>p.name==="Model Media Management Web UI"?"Model Media Web UI":p.name;
export const day=(date=new Date())=>new Intl.DateTimeFormat("sv-SE",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Los_Angeles"}).format(date);
export function stamp(date:string,long=false,year=false){return new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{weekday:long?"long":undefined,month:long?"long":"short",day:"numeric",year:long||year?"numeric":undefined,timeZone:"UTC"})}
export const verified=(e:Entry)=>["Verified","Resolved"].includes(e.status);
export const pending=(e:Entry)=>!verified(e)&&e.status!=="Recorded";
export const bug=(e:Entry)=>e.kind==="Bug"&&pending(e);
export const issue=(e:Entry)=>e.kind==="Bug"||["Failed","Incomplete"].includes(e.status);
export const planned=(e:Entry)=>e.status==="Planned";
export const priority=(e:Entry)=>pending(e)&&e.priority!=="None";
export const recent=(a:Entry,b:Entry)=>b.date.localeCompare(a.date)||(b.modified||0)-(a.modified||0);
export const rank=(a:Entry,b:Entry)=>a.priority.localeCompare(b.priority)||recent(a,b);
export const versions=(rows:Entry[])=>[...new Set(rows.map(e=>e.version).filter(Boolean))].sort((a,b)=>b.localeCompare(a,"en",{numeric:true}));
export const modes:Record<string,(e:Entry)=>boolean>={"Open bugs":bug,"Verified work":verified,"Planned work":planned,"Needs review":e=>pending(e)&&!planned(e),"Issues":issue,"Priorities":priority,"Tests":e=>e.kind==="Test","Releases":e=>e.kind==="Release","Logs & installs":e=>["Install note","Log"].includes(e.kind),"Artifacts":e=>e.files.length>0};
export function matches(e:Entry,f:Filters,name=""){
 if(f.mode&&Object.hasOwn(modes,f.mode)&&!modes[f.mode](e))return false;
 if(f.from&&f.from>e.date||f.to&&f.to<e.date)return false;
 if(f.platform&&f.platform!==e.platform&&!(e.platform==="Both"&&["Ubuntu","Termux"].includes(f.platform)))return false;
 if((["area","status","version","kind","priority"] as const).some(k=>f[k]&&e[k]!==f[k]))return false;
 const text=[name,e.title,e.kind,e.area,e.status,e.notes,e.code,e.platform,e.date,e.priority,e.version,"v"+e.version,...e.files.map(f=>f.name)].join(" ").toLowerCase();
 return f.q.toLowerCase().trim().split(/\s+/).every(q=>text.includes(q))
}
export function review(date:string,projects:Project[],entries:Entry[],platform="",full=false){
 const lines=["# Daily review · "+stamp(date,false,true)+(platform?" · "+platform:"")];
 for(const p of projects){
  const history=entries.filter(e=>e.project===p.id&&e.date<=date&&matches(e,{...empty,platform}));
  const today=history.filter(e=>e.date===date);
  const unresolved=history.filter(e=>pending(e)&&issue(e)).sort(rank);
  const next=history.filter(priority).sort(rank);
  if(projects.length>1&&!today.length&&!unresolved.length&&!next.length)continue;
  lines.push("","## "+p.name,today.length?today.length+" "+(today.length===1?"update":"updates")+" · "+today.filter(verified).length+" verified · "+today.filter(planned).length+" planned":"No updates recorded for this date.");
  for(const area of areas.slice(0,3)){
   const rs=today.filter(e=>e.area===area&&e.status!=="Recorded");
   if(rs.length)lines.push(area+" · "+rs.filter(verified).length+" verified, "+rs.filter(planned).length+" planned, "+rs.filter(e=>pending(e)&&!planned(e)).length+" for review");
  }
  const group=(name:string,items:Entry[],max=2,details=true)=>{
   if(!items.length)return;
   lines.push("","### "+name);
   for(const r of items.slice(0,full?undefined:max)){
    lines.push("- "+(r.priority!=="None"?r.priority+" · ":"")+r.title+" ["+[r.version,r.status,r.platform==="General"?"":r.platform].filter(Boolean).join(" · ")+"]");
    if(full&&details&&r.notes)lines.push("  "+r.notes.replaceAll("\n","\n  "));
   }
   if(!full&&items.length>max)lines.push("Plus "+(items.length-max)+" more.");
  };
  group("Verified progress",today.filter(e=>verified(e)&&e.kind!=="Test"));
  group("Test results",today.filter(e=>e.kind==="Test"),3);
  group("Planned work",today.filter(e=>planned(e)&&e.kind!=="Test"));
  group("Releases and notes",today.filter(e=>e.status==="Recorded"&&e.kind!=="Test"));
  group("Other activity",today.filter(e=>pending(e)&&!planned(e)&&e.kind!=="Test"&&!issue(e)));
  group("Open bugs and incomplete work",unresolved,3,false);group("Next priorities",next,3,false);
 }
 if(lines.length===1)lines.push("","No dated updates or outstanding priorities.");
 return lines.join("\n")
}
