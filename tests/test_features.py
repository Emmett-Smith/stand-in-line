"""The page's JavaScript and the study's C++ must see the same line the same way: same simulated day, same moments, same numbers."""

import subprocess, os, sys, numpy as np, json, tempfile, struct

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, R + "/study")
JS = r"""
const fs=require('fs'),zlib=require('zlib'),R=process.argv[2],D=process.argv[3];const{Exchange}=require(R+'/web/sim.js'),{Watch}=require(R+'/web/value.js'),F=require(R+'/web/flow.js');
const N=600000,b=Buffer.alloc(20*N);let i=0,W=null;const base=9.4*3600;
const rec=(t,ty,s,id,sh,px)=>{const o=i++*20;b.writeUIntLE(Math.round((base+t)*1e9),o,6);b[o+6]=ty.charCodeAt(0);b[o+7]=s?83:66;b.writeUInt32LE(id,o+8);b.writeUInt32LE(sh,o+12);b.writeUInt32LE(px*100,o+16)};
class E2 extends Exchange{tell(ty,s,o,sh){if(o){rec(this.t,ty,s,o.id,ty==='D'?0:sh,o.px);if(W)W.event(ty,s,o,sh,this.t)}}}
const e=new E2(F,5);e.t=1e-6;W=new Watch(e);const want=JSON.parse(fs.readFileSync(0,'utf8')||'[]');const out=[];let k=0;
// stop at every event so the state between events can be read
const step=e.run;let end=5400;while(e.t<end){const[sum,ev]=e.rates();const dt=-Math.log(1-e.r())/sum,next=e.cool();let t2=e.t+dt,fire=true;if(t2>next){t2=next;fire=false}
 while(k<want.length&&base+want[k][2]<base+t2-1e-9&&want[k][2]>=e.t-2e-9){const w=want[k++];const l=e.lane(w[0],w[1]);out.push(W.features(w[0],w[1],l.sh,e.t))}
 while(k<want.length&&want[k][2]<e.t-2e-9){out.push(null);k++}
 const t0=base+e.t; if(t0+0>9*3600+35*60)W.pass(t2-e.t);e.t=t2;if(fire){const u=e.r()*sum;let q=0;while(q<ev.length-1&&ev[q][0]<u)q++;ev[q][1]();W.look(e.t)}}
if(!want.length)fs.writeFileSync(D+'/S.bin.gz',zlib.gzipSync(b.subarray(0,i*20)));else console.log(JSON.stringify(out));
"""


def test_same_numbers():
    from common import ODT, NF, NAMES

    with tempfile.TemporaryDirectory() as d:
        open(d + "/x.js", "w").write(JS)
        run = lambda s: subprocess.run(
            ["node", d + "/x.js", R, d], input=s, capture_output=True, text=True, check=True
        ).stdout
        run("[]")
        open(d + "/q", "wb").write(struct.pack("<QQf", 1, 1, 20000.0))
        subprocess.run(
            [R + "/engine/sim", "probe", d + "/S.bin.gz", d + "/q", d + "/o", "20", "4"],
            check=True,
            capture_output=True,
        )
        o = np.fromfile(d + "/o.orders", ODT)
        x = np.fromfile(d + "/o.states", "f2").reshape(-1, NF)
        w = np.fromfile(d + "/o.owner", "u4")
        first = np.array([np.flatnonzero(w == i)[0] for i in range(len(o))])
        t = o["t0"] / 1e9 - 9.4 * 3600
        js = json.loads(
            run(json.dumps([[int(a), int(b), float(c)] for a, b, c in zip(o["side"], o["px"], t)]))
        )
        ok = [i for i, r in enumerate(js) if r]
        a = np.array([js[i] for i in ok])
        b = x[first][ok]
        err = np.abs(a - b)
        print(len(ok), "of", len(o), "moments compared")
        print({n: round(float(e), 4) for n, e in zip(NAMES, np.percentile(err, 99, axis=0)) if e > 0.01})
        assert len(ok) > 300 and (np.percentile(err, 95, axis=0) < 0.05).all()


if __name__ == "__main__":
    test_same_numbers()
    print("ok")
