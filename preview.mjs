// Builds a single-file, hash-routed preview of dist/ (works when hosted without a real web server).
import fs from 'node:fs'; import path from 'node:path';
const DIST='dist', OUT=process.argv[2]||'/tmp/preview/index.html';
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const routeOf=p=>{p=p.replace(/index\.html$/,'').replace(/^\/|\/$/g,'');return 'p-'+(p===''?'home':p.replace(/\//g,'-'))};
const pages={}; const routes=new Set();
const files=walk(DIST).filter(f=>f.endsWith('index.html'));
for(const f of files) routes.add(routeOf('/'+path.relative(DIST,f)));
const mime={'.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}; const cache={};
const dataUri=p=>cache[p]||(cache[p]='data:'+mime[path.extname(p)]+';base64,'+fs.readFileSync(path.join(DIST,p)).toString('base64'));
for(const f of files){
  const rel='/'+path.relative(DIST,f); const html=fs.readFileSync(f,'utf8');
  const title=html.match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g,'&');
  let body=html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script src="[^"]*main\.js[^"]*" defer><\/script>/,'');
  body=body.replace(/"formEndpoint":"[^"]*"/,'"formEndpoint":""');
  body=body.replace(/<a ([^>]*?)href="(\/[^"]*)"([^>]*)>/g,(m,a,h,b)=>{
    if(h.startsWith('//')) return m;
    const [pathPart,rest]=[h.split(/[?#]/)[0],h.includes('?')?h.split('?')[1].split('#')[0]:''];
    let r=routeOf(pathPart); if(!routes.has(r)) r='p-home';
    return `<a ${a}href="#${r}"${rest?` data-q="${rest.replace(/"/g,'&quot;')}"`:''}${b}>`;});
  body=body.replace(/\bsrc="(\/assets\/img\/[^"]+)"/g,(m,s)=>`src="${dataUri(s)}"`);
  pages[routeOf(rel)]={t:title,b:body};
}
const css=fs.readFileSync(path.join(DIST,'assets/style.css'),'utf8');
const js=fs.readFileSync(path.join(DIST,'assets/main.js'),'utf8').replace(/<\/script/gi,'<\\/script');
const pj=JSON.stringify(pages).replace(/</g,'\\u003c');
const router=`(function(){var P=JSON.parse(document.getElementById('pages').textContent),app=document.getElementById('app'),JS=document.getElementById('mainjs').textContent,nextQ='';
function show(r,q){var pg=P[r]||P['p-home'];document.title=pg.t;window.__tqQuery=q||'';app.innerHTML=pg.b;var s=document.createElement('script');s.textContent=JS;document.body.appendChild(s);s.remove();window.scrollTo({top:0,behavior:'instant'});}
function route(){var h=location.hash.slice(1);show(h.indexOf('p-')===0?h:'p-home',nextQ);nextQ='';}
window.addEventListener('hashchange',route);
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;var h=a.getAttribute('href');if(!h||h.charAt(0)!=='#')return;
if(h.indexOf('#p-')===0){nextQ=a.getAttribute('data-q')||'';if(location.hash===h){e.preventDefault();route();}return;}
e.preventDefault();var el=document.getElementById(h.slice(1));if(el)el.scrollIntoView({behavior:'smooth'});});
route();})();`;
const out=`<title>Tarteela Online Quran Institute</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400&family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap">
<style>${css}</style>
<div id="app"></div>
<script type="application/json" id="pages">${pj}</script>
<script type="text/plain" id="mainjs">${js}</script>
<script>${router}</script>`;
fs.mkdirSync(path.dirname(OUT),{recursive:true}); fs.writeFileSync(OUT,out);
console.log(Object.keys(pages).length+' pages, '+(out.length/1e6).toFixed(2)+' MB');
