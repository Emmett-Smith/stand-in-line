// Plays many orders through the page itself, always staying, and prints what each place earned there.
import { execFileSync } from "node:child_process";
const js = `(()=>{const out={};for(const [k,n] of [[0,'front'],[2,'half'],[4,'end']]){HALL.at(k);HALL.done.length=0;let s=0;for(let i=0;i<450;i++){HALL.join(i%2);let g=0;while(HALL.me&&g++<3000)HALL.step(.25);if(HALL.me)HALL.leave();for(let j=0;j<50;j++)HALL.step(.25)}const d=HALL.done.filter(x=>x.mine);const v=d.map(x=>x.mine.v);const m=v.reduce((a,b)=>a+b,0)/v.length;out[n]=[v.length,+m.toFixed(3),+(Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0))/v.length).toFixed(3),+(d.filter(x=>x.how==='fill').length/d.length).toFixed(2),d.filter(x=>!x.stay).length]}return out})()`;
console.log(
  execFileSync(
    "node",
    ["tools/shot.mjs", process.argv[2] || "http://localhost:8931/web/", "1000x700", js, "10", ""],
    { encoding: "utf8" },
  ),
);
