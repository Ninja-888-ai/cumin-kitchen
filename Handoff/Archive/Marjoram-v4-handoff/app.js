const $=q=>document.querySelector(q),main=$('main'),dlg=$('dialog'),e=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),round=x=>Math.round(x*100)/100,copy=structuredClone
const aliases={}
'171287 egg|eggs|large eggs;172688 bread|whole wheat bread;173410 butter|salted butter;167762 strawberries;170894 yogurt|greek yogurt;168894 flour|plain flour|all purpose flour;171265 milk|whole milk;169661 maple syrup;171705 avocado;170457 tomato|tomatoes;168462 spinach;168877 rice|dry rice|white rice;170899 cheddar;171509 chicken|chicken breast;170000 onions|onion;170173 coconut milk;170924 curry powder;175167 salmon;167747 lemon juice;169736 pasta|dry pasta;171185 pesto;170845 mozzarella;173241 tortillas;171413 olive oil|extra virgin olive oil;173904 oats;169655 sugar;173468 salt;169230 garlic'.split(';').forEach(x=>x.slice(7).split('|').forEach(n=>aliases[n]=x.slice(0,6)))
function parse(raw){
 let str=raw.trim().toLowerCase().replace(/[½¼¾⅓⅔⅛]/g,x=>' '+({'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8'})[x]+' ').trim()
 let m=str.match(/^(?:(\d+)\s+)?(\d+(?:\.\d+)?)(?:\/(\d+))?\s*(kilograms?|kg|grams?|g|ounces?|oz|pounds?|lbs?|cups?|slices?|cloves?|tbsp|tsp|tablespoons?|teaspoons?|ml|l)?\b\s*(.*)$/)
 if(!m)return {raw,name:str}
 let q=+(m[1]||0)+m[2]/(m[3]||1),unit=(m[4]||'').replace(/s$/,'').replace(/^gram$/,'g').replace(/^kilogram$/,'kg').replace(/^pound$/,'lb').replace(/^ounce$/,'oz').replace('tablespoon','tbsp').replace('teaspoon','tsp')
 let name=m[5].split(',')[0].trim().replaceAll('-',' '),id=Object.hasOwn(aliases,name)?aliases[name]:''
 return {raw,q,unit,name,id}
}
function weight(a){
 if(a.manual>0)return +a.manual
 let u=a.unit,p=foods[a.id]?.[2]||{},cup=p.cup
 let f=({kg:1000,g:1,oz:28.349523125,lb:453.59237,cup,ml:cup/236.588,l:cup*1000/236.588,tbsp:p.tbsp||p.tablespoon||cup/16,tsp:p.tsp||cup/48,slice:p.slice,clove:p.clove,'':a.id==='171287'?p.large:undefined})[u]
 return a.q*f
}
const labels=['kcal','Protein','Carbs','Fat','Fiber']
function nutrition(r){
 const totals=[0,0,0,0,0];let gaps=new Set()
 r.lines.forEach(a=>totals.forEach((_,j)=>{const v=foods[a.id]?.[1][j],g=weight(a);if(v==null||!Number.isFinite(g)||g<=0)gaps.add(j);else totals[j]+=v*g/100/r.servings}))
 return totals.map((x,i)=>gaps.has(i)||!r.lines.length?null:x)
}
const seed=['Egg on toast|Breakfast, Quick|1 egg;2 slices bread;5 g butter','Berry yogurt|Breakfast, Quick|80 g strawberries;180 g Greek yogurt','Maple pancakes|Breakfast, Weekend|80 g flour;1 egg;120 ml milk;1 tbsp maple syrup','Avocado salad|Vegetarian, Lunch|100 g avocado;100 g tomatoes;80 g spinach','Garden grain bowl|Lunch, Rice|75 g dry rice;50 g spinach;100 g tomatoes','Cheddar toastie|Lunch, Quick|2 slices bread;60 g cheddar;5 g butter','Chicken curry|Dinner, Rice|150 g chicken;75 g dry rice;55 g onions;100 g coconut milk;5 g curry powder','Lemon salmon|Dinner, Fish|160 g salmon;20 g lemon juice;75 g dry rice','Basil pesto pasta|Dinner, Pasta|100 g pasta;35 g pesto;80 g tomatoes','Margherita pizza|Dinner, Weekend|130 g flour;80 g mozzarella;100 g tomatoes','Chicken tacos|Dinner, Quick|140 g chicken;78 g tortillas;100 g avocado;30 g onions'].map((x,i)=>{let [name,tags,list]=x.split('|');return {name,tags,minutes:[10,5,25,15,20,10,40,30,20,35,25][i],servings:1,photo:'photos/'+(i+1)+'.jpg',lines:list.split(';').map(parse)}})
const demo=[0,3,6,1,6,7,0,5,8,1,8,10,0,10,-1,2,4,9,1,-2,7].map((r,i)=>({r,n:2,from:({4:2,10:8,13:11})[i]??-1}))
const db=JSON.parse(localStorage.marjoram4||'null')||{book:seed,weeks:{},templates:[['Our usual week',demo]],people:['Me','Partner'],edits:{}},book=db.book
function save(){try{localStorage.marjoram4=JSON.stringify(db)}catch{alert('Storage full. Export a backup before leaving.');return false}return true}
function modal(title,b){dlg.innerHTML='<div class="row"><h2>'+e(title)+'</h2><button onclick="dlg.close()">×</button></div>'+b;dlg.showModal();dlg.scrollTop=0}
let draft,index
function start(){
 modal('Add a recipe',`<p>Import from a public recipe page, or write your own.</p><label>Recipe URL<input id="url" type="url" placeholder="https://…"></label><button class="green" id="read" onclick="readURL()">Read recipe</button><p class="warn" id="error"></p><hr><p>Cookbook, family recipe or a site that blocks imports?</p><button onclick="editor(-1,{source:$('#url').value})">Type or paste ingredients →</button>`)
}
async function readURL(){
 const url=$('#url').value.trim(),button=$('#read'),error=$('#error')
 if(!/^https?:\/\//i.test(url)){error.textContent='Enter a full URL starting with https://';return}
 button.disabled=true;button.textContent='Reading…'
 try{
 if(location.protocol==='file:')throw Error('Start Launch.command and open http://127.0.0.1:8765 for URL import.')
 const data=await (await fetch('/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})})).json()
 if(data.error)throw Error(data.error)
 if(button.isConnected)editor(-1,{...data,lines:data.ingredients.map(parse)})
 }catch(err){error.textContent=err.message}finally{button.disabled=false;button.textContent='Read recipe'}
}
function editor(i,d={}){
 index=i;draft=copy(i<0?{lines:[],servings:2,...d}:book[i]);dlg.close()
 let r=draft
 main.innerHTML=`<div class="row"><h1>${i<0?'New recipe':'Edit recipe'}</h1><div class="flex"><button onclick="go(1)">Cancel</button><button class="green" onclick="commit()">Save recipe</button></div></div>
 <div class="split"><div><div class="box"><label>Recipe name<input id="name" value="${e(r.name)}" placeholder="Give your dish a name"></label><div class="flex"><label>Servings<input id="yield" type="number" min="1" step="1" value="${e(r.servings)}" oninput="draft.servings=+this.value;calc()"></label><label>Total minutes<input id="minutes" type="number" min="0" value="${e(r.minutes)}"></label><label>Tags<input id="tags" value="${e(r.tags)}" placeholder="Dinner, Quick"></label></div>${r.yieldText?'<p>Original yield · '+e(r.yieldText)+' — verify serving count.</p>':''}<label>Source URL<input id="source" value="${e(r.source)}"></label></div>
 <div class="box"><div class="row"><h2>Ingredients</h2><button onclick="bulk()">Paste list</button></div><p class="muted">Enter the whole recipe, one ingredient per line. Try “1 ½ cups flour” or “2 eggs”. Review each USDA match and gram weight.</p><div class="line"><small>Recipe text</small><small>USDA food · click to change</small><small>Grams</small></div><div id="lines"></div><p><button onclick="addLine()">＋ Ingredient</button></p></div>
 <div class="box"><h2>Method</h2><label>Instructions<textarea id="steps">${e(r.steps)}</textarea></label></div></div>
 <div class="sticky"><div class="box"><h3>Nutrition per serving</h3><div id="calc"></div><small>USDA SR Legacy · estimates from ingredients. Volume conversions use US cups and specific food weights.</small></div>
 <div class="box"><h3>Recipe photo</h3><div id="pic">${picture(r)}</div>${/^https?:/.test(r.image||'')?'<a target="_blank" rel="noreferrer" href="'+e(r.image)+'">View original image ↗</a>':''}<label>Choose local photo<input type="file" accept="image/*" onchange="photo(this)"></label></div></div></div>`
 lines();scrollTo(0,0)
}
function picture(r){return r.photo?'<img class="cover" src="'+e(r.photo)+'" alt="">':'<div class="blank">❧</div>'}
async function photo(input){try{let img=await createImageBitmap(input.files[0]),c=document.createElement('canvas'),s=Math.min(1,680/Math.max(img.width,img.height));c.width=img.width*s;c.height=img.height*s;c.getContext('2d').drawImage(img,0,0,c.width,c.height);draft.photo=c.toDataURL('image/jpeg',.8);$('#pic').innerHTML=picture(draft)}catch{alert('Choose a JPEG or PNG file.')}}
function bulk(){modal('Paste ingredients',`<p>One ingredient per line. This adds to your current list.</p><textarea id="bulk" placeholder="1 cup flour&#10;2 eggs&#10;120 ml milk"></textarea><button class="green" onclick="draft.lines.push(...$('#bulk').value.split(/\\n/).map(x=>x.trim()).filter(Boolean).map(parse));dlg.close();lines()">Add ingredients</button>`)}
function addLine(){draft.lines.push(parse(''));lines();$('.line:last-child input')?.focus();$('#lines').lastElementChild.firstElementChild.focus()}
function lines(){
 $('#lines').innerHTML=draft.lines.map((a,i)=>`<div class="line"><input value="${e(a.raw)}" placeholder="e.g. 1 cup flour" oninput="updateLine(${i},this.value)" onkeydown="if(event.key==='Enter')addLine()"><button id="food${i}" onclick="match(${i})"></button><input id="gram${i}" type="number" step="any" min="0" placeholder="Enter g" oninput="draft.lines[${i}].manual=+this.value;calc()"><button onclick="draft.lines.splice(${i},1);lines()">×</button></div>`).join('')
 draft.lines.forEach((a,i)=>setFood(i));calc()
}
function setFood(i){let a=draft.lines[i],b=$('#food'+i);b.textContent=b.title=foods[a.id]?.[0]||'Find a match';b.className=a.id?'':'warn';$('#gram'+i).value=round(weight(a))||''}
function updateLine(i,v){draft.lines[i]=parse(v);setFood(i);calc()}
function calc(){
 let n=nutrition(draft),missing=draft.lines.filter(x=>!foods[x.id]||!(weight(x)>0)).length
 $('#calc').innerHTML=draft.servings>0?n.map((x,j)=>'<p class="row">'+labels[j]+'<b>'+(x==null?'—':round(x)+(j?' g':''))+'</b></p>').join('')+(n.includes(null)?'<p class="warn">'+(missing?missing+' lines need a food match or weight.':'Incomplete data. Missing nutrients are left blank.')+'</p>':''):'<p>Enter the number of servings.</p>'
}
function match(i){
 modal('Match ingredient',`<p>${e(draft.lines[i].raw)}</p><input id="query" placeholder="Search USDA" oninput="results(${i})"><div class="matches"></div>`)
 $('#query').value=draft.lines[i].name;results(i);$('#query').select()
}
function results(i){
 let terms=$('#query').value.toLowerCase().split(/\s+/)
 $('.matches').innerHTML=Object.keys(foods).filter(k=>terms.every(q=>foods[k][0].toLowerCase().includes(q))).slice(0,45).map(k=>`<button onclick="draft.lines[${i}].id='${k}';dlg.close();lines()">${e(foods[k][0])}<br><small>FDC ${k} · ${foods[k][1][0]??'—'} kcal / 100 g</small></button>`).join('')||'<p>Try fewer words or a singular name.</p>'
}
function commit(){
 const r=draft
 if(!$('#name').value.trim()||!Number.isInteger(r.servings)||r.servings<1)return alert('Enter a title and a positive whole number of servings.')
 Object.assign(r,{name:$('#name').value.trim(),minutes:+$('#minutes').value,tags:$('#tags').value,source:$('#source').value,steps:$('#steps').value,lines:r.lines.filter(a=>a.raw.trim())})
 book[index<0?book.length:index]=r;go(1)
}
const tabs=['My week','Recipes','Preparation','Groceries','Templates','Nutrition'],days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],meals=['Breakfast','Lunch','Dinner'],label=i=>days[Math.floor(i/3)]+' '+meals[i%3],title=s=>book[s.r]?.name??(s.r===-1?'Eating out':'Open')
let offset=0,key,w,tab=0,undo,side=false,ed
const now=new Date(),date=d=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()+6)%7+offset*7+d)
function load(n){offset=n;key=date(0).toDateString();w=db.weeks[key]??=copy(offset?demo.map(()=>({r:-2,n:2,from:-1})):demo);ed=db.edits[key]??={};undo=null;go(0)}
function go(i=tab){
 dlg.close();tab=i;save()
 $('nav').innerHTML=tabs.map((n,j)=>`<button class="${i===j?'on':''}" onclick="go(${j})">${n}</button>`).join('')
 let range=date(0).toLocaleDateString('en-US',{month:'long',day:'numeric'})+' – '+date(6).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
 main.innerHTML=`<div class="row"><h1>${i?tabs[i]:range}</h1><div class="flex">${i?'<small>'+range+'</small>':''}<button onclick="load(offset-1)">‹</button><button onclick="load(0)">Today</button><button onclick="load(offset+1)">›</button>${i===1?'<button class="green" onclick="start()">＋ New recipe</button>':'<button class="green" onclick="go('+(i?0:3)+')">'+(i?'Back to week':'View groceries')+'</button>'}</div></div><section></section>`
 ;[calendar,library,shopping,shopping,templates,dashboard][i]()
}
function portions(i){return w.reduce((a,s,j)=>a+(j===i||s.from===i?s.n:0),0)}
function calendar(){
 $('section').innerHTML=`<p class="flex"><button onclick="side=!side;calendar()">＋ ${side?'Hide':'Browse'} recipes</button><button onclick="attendance()">Who’s home?</button>${undo?'<button onclick="restore()">Undo</button>':''}<small>${w.filter(s=>s.from>=0).length} leftovers · ${w.filter(s=>s.r===-1).length} eating out · Click a meal to edit or remove it</small></p><div style="display:flex"><div class="grid" style="flex:1"><span></span>${days.map((d,i)=>'<b class="day">'+d+' '+date(i).getDate()+'</b>').join('')}${meals.map((m,k)=>'<b class="meal">'+m+'</b>'+days.map((d,j)=>{
 let i=j*3+k,s=w[i],r=book[s.r]
 return `<button class="tile ${r?'':'empty'} ${s.r===-1?'out':''}" onclick="slot(${i})" draggable="${!!r}" ondragstart="event.dataTransfer.setData('text/plain','${i}')" ondragover="event.preventDefault()" ondrop="drop(event,${i})">${r?picture(r)+'<strong>'+e(r.name)+'</strong><small>'+(s.from>=0?'↳ Leftovers':r.minutes+' min')+' · '+s.n+' served'+(portions(i)>s.n?' / '+portions(i)+' cooked':'')+'</small>':s.r===-1?'Eating out':'＋ Add meal'}</button>`
 }).join('')).join('')}</div>${side?'<aside><h3>Drag to a meal</h3><input style="width:100%" placeholder="Find a recipe" oninput="rail(this.value)"><div id="rail"></div></aside>':''}</div><div class="panel row"><b>Shared prep · ${totals().filter(a=>a.uses.length>1).length} ingredients used in multiple batches</b><button onclick="go(2)">Review prep →</button></div>`
 if(side)rail('')
}
function rail(q){$('#rail').innerHTML=book.map((r,i)=>(r.name+r.tags).toLowerCase().includes(q.toLowerCase())?`<button draggable="true" ondragstart="event.dataTransfer.setData('text/plain','r${i}')" onclick="schedule(${i})">${e(r.name)}</button>`:'').join('')}
function before(){undo=copy([w,ed])}
function restore(){[w,ed]=undo;db.weeks[key]=w;db.edits[key]=ed;undo=null;go(0)}
function drop(ev,i){ev.preventDefault();let x=ev.dataTransfer.getData('text/plain');if(/^r\d+$/.test(x)&&book[x.slice(1)])return slot(i,+x.slice(1));if(!/^\d+$/.test(x)||!w[x])return;let j=+x,t=copy(w);[t[i],t[j]]=[t[j],t[i]];t.forEach(a=>a.from=a.from===i?j:a.from===j?i:a.from);if(t.some((a,k)=>a.from>=k))return alert('Cook before serving leftovers.');before();w=db.weeks[key]=t;go()}
function slot(i,r){
 let s=w[i],v=r??(s.from>=0?'L'+s.from:s.r)
 modal(label(i),`<label>Meal<select id="pick" onchange="$('#again').hidden=!(+this.value>=0)"><option value="-2">Open</option><option value="-1">Eating out</option>${book.map((a,j)=>'<option value="'+j+'">'+e(a.name)+'</option>').join('')}${w.map((a,j)=>a.r>=0&&a.from<0&&j<i?'<option value="L'+j+'">Leftovers · '+e(title(a))+' from '+label(j)+'</option>':'').join('')}</select></label><label>Servings<input type="number" min="1" id="count" value="${s.n}"></label><label id="again">Eat again<select id="link"><option value="-1">Just this meal</option>${w.map((a,j)=>j>i&&(a.r===-2||a.from===i)?'<option value="'+j+'">'+label(j)+'</option>':'').join('')}</select></label><p>${r!=null&&s.r!==-2?'Replaces '+e(title(s)):''}</p><button class="green" onclick="commitSlot(${i})">Save meal</button> ${s.r!==-2?'<button class="danger" onclick="commitSlot('+i+',true)">Remove meal</button>':''}`)
 $('#pick').value=v;$('#pick').onchange();$('#link').value=w.findIndex(a=>a.from===i)
}
function commitSlot(i,remove=false){
 let v=remove?'-2':$('#pick').value,from=v.startsWith('L')?+v.slice(1):-1,r=from<0?+v:w[from].r,j=+v>=0?+$('#link').value:-1,n=+$('#count').value
 if(!Number.isInteger(n)||n<1)return alert('Enter a positive number of people.')
 if(w.some((a,k)=>a.from===i&&k!==j)&&!confirm('Clear linked leftovers too?'))return
 before();w.forEach(a=>{if(a.from===i){a.from=-1;a.r=-2}})
 w[i]={r,n,from,home:w[i].n===n?w[i].home:null};if(j>=0)Object.assign(w[j],{r,from:i});go(0)
}
const home=s=>s.r===-1?[false,false]:s.home??[true,s.n>1]
function attendance(){
 modal('Who’s home?',`<p>Zero diners marks a meal out and clears its recipe.</p><div style="display:grid;grid-template-columns:2fr repeat(3,1fr);align-items:center;gap:8px">Meal${db.people.map((x,i)=>'<input id="p'+i+'" value="'+e(x)+'">').join('')}<b>Guests</b>${w.map((s,i)=>'<span>'+label(i)+'</span>'+home(s).map((a,j)=>'<input id="h'+i+j+'" type="checkbox" '+(a?'checked':'')+'>').join('')+'<input type="number" min="0" id="g'+i+'" value="'+(s.r===-1?0:s.n-home(s).filter(Boolean).length)+'">').join('')}</div><button class="green" onclick="scheduleSave()">Save schedule</button>`)
}
function scheduleSave(){
 const t=w.map((s,i)=>{let home=[0,1].map(j=>$('#h'+i+j).checked),n=home.filter(Boolean).length+(+$('#g'+i).value);return n?{...s,n,home,r:s.r===-1?-2:s.r}:{r:-1,n:2,from:-1}})
 if(t.some((a,i)=>!$('#g'+i).checkValidity()))return alert('Check guest counts')
 if(t.some(s=>s.from>=0&&t[s.from].r<0)&&!confirm('Clear leftovers without a cooking session?'))return
 t.forEach(s=>{if(s.from>=0&&t[s.from].r<0){s.r=-2;s.from=-1}})
 before();db.people=[$('#p0').value,$('#p1').value];w=db.weeks[key]=t;go()
}
const tags=r=>r.tags.split(',').map(t=>t.trim()).filter(Boolean)
function library(){
 $('section').innerHTML=`<p class="flex"><input placeholder="Search recipes or tags" id="search" oninput="filter()"><select id="tag" onchange="filter()"><option value="">All tags</option>${[...new Set(book.flatMap(tags))].map(t=>'<option>'+e(t)+'</option>').join('')}</select><button onclick="backup()">Export data</button></p><div class="gallery"></div>`;filter()
}
function filter(){
 $('.gallery').innerHTML=book.map((r,i)=>(r.name+r.tags).toLowerCase().includes($('#search').value.toLowerCase())&&(!$('#tag').value||tags(r).includes($('#tag').value))?`<article>${picture(r)}<div class="pad"><h3>${e(r.name)}</h3><p>${r.minutes} min · ${Math.round(nutrition(r)[0])||'—'} kcal per serving</p><p>${tags(r).map(t=>'<span class="chip">'+e(t)+'</span>').join('')}</p><div class="row"><button onclick="editor(${i})">Edit recipe</button><button class="green" onclick="schedule(${i})">＋ Add to week</button></div></div></article>`:'').join('')||'No matches'
}
function backup(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='Marjoram-data.json';a.click()}
function schedule(i){modal('Add '+book[i].name,`<label>Day and meal<select id="place">${w.map((s,j)=>'<option value="'+j+'">'+label(j)+' · '+e(title(s))+'</option>').join('')}</select></label><button class="green" onclick="slot(+$('#place').value,${i})">Set portions →</button>`);$('#place').value=Math.max(0,w.findIndex(s=>s.r===-2))}
function totals(){
 let all=new Map()
 w.forEach((s,i)=>{if(s.r<0||s.from>=0)return
 const r=book[s.r],scale=portions(i)/r.servings
 r.lines.forEach(a=>{
 let gram=weight(a),mass=Number.isFinite(gram)&&gram>0,name=a.name||a.raw,u=mass?'g':a.unit||'',v=(mass?gram:a.q)*scale,k=JSON.stringify([name,u]),b=all.get(k)||{name,u,sum:0,uses:[],k}
 b.sum+=v;b.uses.push(label(i)+' · '+(v?round(v)+' '+u:'Review '+a.raw));all.set(k,b)
 })})
 return [...all.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(a=>({...a,qty:Number.isFinite(a.sum)?round(a.sum)+' '+a.u:'Check amount'}))
}
function shopping(){
 let g=tab===3
 $('section').innerHTML=`<div class="narrow">${g?'<p class="flex"><button class="green" onclick="exportList()">Export groceries</button><button onclick="ed=db.edits[key]={};save();shopping()">Reset edits</button></p>':'<p>Compare timing and storage before combining tasks.</p>'}${totals().map((a,i)=>!g&&a.uses.length<2?'':`<div class="box"><div class="row"><h3>${e(a.name)} · ${e(a.qty)}</h3>${g?`<div><input id="qty${i}" value="${e(ed[a.k]??a.qty)}" onchange="ed[totals()[${i}].k]=this.value;save()"> <button onclick="ed[totals()[${i}].k]='';save();shopping()">Exclude</button></div>`:`<label style="flex:none" class="flex">Reviewed <input type="checkbox" ${ed['done'+a.k+a.sum]?'checked':''} onchange="ed['done'+totals()[${i}].k+totals()[${i}].sum]=this.checked;save()"></label>`}</div><small>${e(a.uses.join(' / '))}</small></div>`).join('')}${g?'<label>Extra items<textarea oninput="ed.extra=this.value;save()">'+e(ed.extra)+'</textarea></label>':''}</div>`
}
function exportList(){modal('Export groceries',`<p>Copy to Reminders or Keep, or open an email draft.</p><textarea id="list" style="height:300px">${e(totals().map(a=>(ed[a.k]??a.qty)?a.name+' — '+(ed[a.k]??a.qty):'').concat(ed.extra).filter(Boolean).join('\n'))}</textarea><button class="green" onclick="$('#list').select();document.execCommand('copy')">Copy list</button> <button onclick="location.href='mailto:?subject=Groceries&body='+encodeURIComponent($('#list').value)">Email draft</button>`)}
function templates(){
 $('section').innerHTML=`<div class="narrow"><div class="box flex"><input id="template" placeholder="Name this week"><button class="green" onclick="if($('#template').value.trim()){db.templates.push([$('#template').value,copy(w)]);go()}">Save current week</button></div>${db.templates.map(([n,t],i)=>`<div class="box"><div class="row"><h3>${e(n)}</h3><div>${i?'<button onclick="if(confirm(\'Delete template?\')){db.templates.splice('+i+',1);go()}">Delete</button>':''} <button onclick="apply(${i})">Apply to week</button></div></div>${meals.map((m,j)=>'<p><b>'+m+'</b> · '+days.map((d,k)=>e(title(t[3*k+j]))).join(' / ')+'</p>').join('')}</div>`).join('')}</div>`
}
function apply(i){if(confirm('Replace the selected week including attendance and grocery edits?')){before();w=db.weeks[key]=copy(db.templates[i][1]);ed=db.edits[key]={};go(0)}}
function dashboard(person=-1){
 let sums=slots=>labels.map((l,j)=>slots.reduce((v,s)=>{if(s.r<0||person>=0&&!home(s)[person])return v;let x=nutrition(book[s.r])[j];return x==null?NaN:v+x*(person<0?s.n:1)},0))
 const stats=t=>'<div class="stats">'+sums(t).map((x,j)=>'<span>'+labels[j]+'<br><b>'+(isNaN(x)?'—':round(x))+'</b></span>').join('')+'</div>'
 $('section').innerHTML=`<div class="narrow"><p><select onchange="dashboard(+this.value)">${['Household and guests',...db.people].map((n,i)=>'<option value="'+(i-1)+'" '+(person===i-1?'selected':'')+'>'+e(n)+'</option>').join('')}</select>　Planned dishes only · nutrients in grams · — means incomplete</p><div class="panel"><h3>Weekly totals</h3>${stats(w)}</div><div class="box">${days.map((d,i)=>{let t=w.slice(3*i,3*i+3);return '<details><summary>'+d+stats(t)+'</summary>'+t.filter(s=>s.r>=0&&(person<0||home(s)[person])).map(s=>e(title(s))+stats([s])).join('')+'</details>'}).join('')}</div></div>`
}
load(0)

