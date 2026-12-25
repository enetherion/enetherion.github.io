// ../yeni99.txt satırlarını (id|alan|düzey|arama|ad tr|ad en|öz tr|öz en) sosyal/deneyler.js listesine ekler ya da günceller.
import fs from 'node:fs';
const f='sosyal/deneyler.js';let s=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');await import('./../sosyal/deneyler.js');
const D=[...globalThis.DENEYLER];for(const l of fs.readFileSync(process.argv[2],'utf8').split('\n').filter(Boolean)){const [id,al,du,an,a,b,c,d]=l.trim().split('|');if(!fs.existsSync(`deneyler/${id}.js`))continue;const k=D.findIndex(x=>x.id===id),o={id,an,al,du:+du,yeni:1,ad:[a,b],oz:[c,d]};if(!d||!globalThis.DENEY_ALAN[al])throw new Error('eksik: '+l);k<0?D.push(o):D[k]={...D[k],...o};}
const bas=s.indexOf('DENEYLER = [')+12;s=s.slice(0,bas)+'\n'+D.map(x=>'  '+JSON.stringify(x)).join(',\n')+'\n];\n';fs.writeFileSync(f,s);console.log(D.length,'deney');
