import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import data from "../seed.json";
import {day,verified,bug,empty,review,matches,versions} from "../frontend/lib/core";
const {projects,entries}=data;
test("Separate projects, unique IDs and evidence for verified work",()=>{
 assert.equal(projects.length,9);assert.equal(entries.length,98);
 assert.equal(new Set(entries.map(x=>x.id)).size,entries.length);
 assert.ok(projects.every(p=>!p.links.length&&entries.some(e=>e.project===p.id)));
 assert.ok(entries.filter(e=>e.project==="ui").every(e=>e.status==="Planned"));
 assert.ok(entries.every(e=>!verified(e)||!!e.notes));
 assert.ok(entries.filter(bug).every(e=>!verified(e)));
});
test("All downloads match the catalog and SHA-256",()=>{
 const files=entries.flatMap(e=>e.files);
 assert.equal(files.length,39);assert.deepEqual(files.map(f=>f.name).sort(),readdirSync("artifacts").sort());
 for(const f of files){
  const buf=readFileSync("artifacts/"+f.name);
  assert.equal(buf.length,f.size);
  assert.equal(createHash("sha256").update(buf).digest("hex"),f.sha)
 }
});
test("Filters include the whole selected day and respect platform, version and area",()=>{
 const rows=entries.filter(e=>matches(e,{...empty,q:"organizer backend",kind:"Test",version:"1.10.9",from:"2026-12-18",to:"2026-12-18",status:"Verified",area:"Gallery",platform:"Linux"},projects.find(p=>p.id===e.project)!.name));
 assert.equal(rows.length,1);assert.equal(rows[0].title,"113 backend checks passed");
 assert.ok(!matches(rows[0],{...empty,to:"2026-12-17"}));
 assert.equal(entries.filter(e=>matches(e,{...empty,kind:"Bug",q:"address already"})).length,1);
 assert.deepEqual(versions(entries.filter(e=>e.project==="po"&&e.kind==="Release")).slice(0,2),["1.10.9","1.10.8"]);
});
test("Daily review uses Pacific time, per-project and platform filters, and carries forward issues",()=>{
 const only=projects.filter(p=>p.id==="dh");
 for(const full of [false,true]){
 const text=review("2026-12-18",only,entries,"",full);
 assert.match(text,/DownloadHub/);assert.doesNotMatch(text,/People Organizer|Model Manager|1\.10\.9/);
 assert.match(text,/46 automated/);assert.match(text,/Address already in use/);
 assert.doesNotMatch(review("2026-12-17",only,entries,"",full),/46 automated/);
 }
 const terms=review("2026-12-18",only,entries,"Termux");
 assert.match(terms,/Retest occupied ports/);assert.doesNotMatch(terms,/46 automated/);
 assert.equal(day(new Date("2026-12-19T03:00:00Z")),"2026-12-18");
});
