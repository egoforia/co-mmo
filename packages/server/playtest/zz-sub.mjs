
import { readFileSync } from 'node:fs';
const p=JSON.parse(readFileSync(process.argv[2],'utf8'));const root=process.argv[3];
const by=new Map(p.nodes.map(n=>[n.id,n]));const par=new Map();for(const n of p.nodes)for(const c of n.children??[])par.set(c,n.id);
const k=n=>`${n.callFrame.functionName||'(anon)'}:${n.callFrame.lineNumber+1}`;const self=new Map(),inc=new Map();let tot=0;
p.samples.forEach((id,i)=>{const d=(p.timeDeltas[i+1]??0)/1000;const path=[];let c=id;while(c!==undefined){path.push(by.get(c));c=par.get(c);}
const at=path.findIndex(n=>n.callFrame.functionName===root);if(at<0)return;tot+=d;const s=path.slice(0,at+1);self.set(k(s[0]),(self.get(k(s[0]))??0)+d);for(const x of new Set(s.map(k)))inc.set(x,(inc.get(x)??0)+d);});
const pr=(m,n)=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,n).map(([a,v])=>v.toFixed(0).padStart(6)+' ms '+a).join('\n');
console.log(root,tot.toFixed(0),'ms\nSELF\n'+pr(self,+(process.argv[4]??15))+'\nINCL\n'+pr(inc,+(process.argv[5]??40)));
