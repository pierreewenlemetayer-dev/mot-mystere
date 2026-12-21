'use strict';
const $=id=>document.getElementById(id);
const norm=s=>s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/Œ/g,'OE').replace(/Æ/g,'AE');
const simple=s=>/^\p{L}+$/u.test(s)&&/^[A-Z]+$/.test(norm(s));
function evaluate(guess,target){const out=Array(target.length).fill('absent'),left={};for(let i=0;i<target.length;i++){if(guess[i]===target[i])out[i]='red';else left[target[i]]=(left[target[i]]||0)+1;}for(let i=0;i<target.length;i++)if(out[i]!=='red'&&left[guess[i]]>0){out[i]='yellow';left[guess[i]]--;}return out;}
function score(won,n,bonus,hints,errors){return won?Math.max(0,110-10*n+bonus-10*hints-5*errors):0;}
let pool=[],allowed=new Set(),used=new Set(),target,entry,known,typed,history,hints,hintRow,errors,bonus,cursor,ended=true,keyColors={},revealing=false;
const REVEAL_STEP_MS=150,REVEAL_PAUSE_MS=220;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let stats={played:0,wins:0,total:0,best:0,streak:0,record:0};try{Object.assign(stats,JSON.parse(localStorage.getItem('mot-mystere-stats')||'{}'));}catch{}
let shareText='';
const copyButton=document.createElement('button');
copyButton.type='button';copyButton.textContent='Copier le résultat';copyButton.hidden=true;
$('again').before(copyButton,document.createTextNode(' '));
copyButton.onclick=async()=>{
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(shareText);}
    else{const field=document.createElement('textarea');field.value=shareText;$('modal').append(field);field.select();let ok;try{ok=document.execCommand('copy');}finally{field.remove();}if(!ok)throw Error('Copie indisponible');}
    copyButton.textContent='Résultat copié !';
  }catch{window.prompt('Copie ce résultat :',shareText);}
};
function modal(title,body,again=false){$('modalTitle').textContent=title;$('result').textContent=body;$('again').hidden=!again;copyButton.hidden=!again;copyButton.textContent='Copier le résultat';if(!$('modal').open)$('modal').showModal();}
function nature(c){return c.map(x=>({'adjectif':'adjectif qualificatif','coordination':'conjonction de coordination','subordination':'conjonction de subordination'}[x]||x.replace(':',' : '))).join(' / ');}
function resetInput(){typed=Array(target.length).fill('');typed[0]=target[0];cursor=1;}
function start(length=null){
  if(revealing)return false;
  const candidates=length===null?pool:pool.filter(x=>x.key.length===length);
  if(!candidates.length)return false;
  let choices=candidates.filter(x=>!used.has(x.key));
  if(!choices.length){for(const x of candidates)used.delete(x.key);choices=candidates;}
  entry=choices[Math.floor(Math.random()*choices.length)];target=entry.key;used.add(target);known=Array(target.length).fill(false);known[0]=true;history=[];hintRow=-1;hints=errors=bonus=0;ended=false;keyColors={[target[0]]:'red'};resetInput();$('message').textContent='';render();return true;}
let returnToResult=false,startedNew=false,pointerOpener=false;
function openNewGame(event){
  const dialog=$('new-game-dialog');
  if(revealing||!pool.length||dialog.open)return;
  returnToResult=$('modal').open;
  if(returnToResult)$('modal').close();
  startedNew=false;pointerOpener=event?.detail>0;
  $('word-length').value='';
  $('abandon-warning').hidden=ended;
  dialog.showModal();
}
$('new-game-form').onsubmit=event=>{
  event.preventDefault();
  const value=$('word-length').value;
  if(!start(value===''?null:Number(value)))return;
  startedNew=true;
  $('new-game-dialog').close();
};
$('cancel-new-game').onclick=()=>$('new-game-dialog').close();
$('new-game-dialog').addEventListener('close',()=>{
  if(returnToResult&&!startedNew)$('modal').showModal();
  else if(startedNew||pointerOpener){$('new').blur();$('restart-title').blur();}
  returnToResult=false;
});
function render(){const grid=$('grid');grid.style.setProperty('--n',target.length);grid.style.setProperty('--font','clamp(10px,'+Math.min(6,70/target.length)+'vw,24px)');grid.replaceChildren();for(let r=0;r<6;r++){const line=document.createElement('div');line.className='line';for(let i=0;i<target.length;i++){const cell=document.createElement('div');cell.className='cell';if(history[r]){cell.textContent=history[r].guess[i];if(i<history[r].revealed)cell.classList.add(history[r].colors[i]);}else if(r===history.length&&!ended&&!revealing){cell.textContent=typed[i]||(known[i]?target[i]:'·');if(!typed[i]&&known[i])cell.classList.add('ghost');if(i===cursor)cell.classList.add('active');cell.onclick=()=>{if(i>0){cursor=i;render();}};}line.append(cell);}grid.append(line);}
$('status').hidden=true;$('new').disabled=revealing;$('restart-title').disabled=revealing;$('help').disabled=revealing;$('stats').disabled=revealing;$('hint').disabled=ended||revealing||hints>=3||hintRow===history.length||known.filter(x=>!x).length<=2;for(const b of $('keyboard').querySelectorAll('button')){b.disabled=ended||revealing;b.classList.remove('red','yellow','absent');if(keyColors[b.dataset.key])b.classList.add(keyColors[b.dataset.key]);}}
function input(k){if(ended||revealing)return;$('message').textContent='';if(k==='Enter'){submit();return;}if(k==='Backspace'){if(cursor>1)cursor--;typed[cursor]='';}else if(/^[A-Z]$/.test(k)&&cursor<target.length){typed[cursor++]=k;}render();}
async function submit(){
  if(ended||revealing)return;
  const guess=typed.map((v,i)=>v||(known[i]?target[i]:'')).join('');
  if(guess.length!==target.length){$('message').textContent='Complète le mot.';return;}
  if(!allowed.has(guess)){$('message').textContent='Mot non reconnu dans le dictionnaire.';return;}
  if(!history.length)bonus=Math.max(0,new Set([...guess].filter(c=>'AEIOU'.includes(c))).size-2)*5;
  errors+=known.filter((v,i)=>v&&guess[i]!==target[i]).length;
  const colors=evaluate(guess,target),rank={absent:1,yellow:2,red:3};
  const row={guess,colors,revealed:0};
  history.push(row);
  revealing=true;
  render();
  // Reveal and update the keyboard one letter at a time, keeping input locked.
  for(let i=0;i<colors.length;i++){
    await pause(REVEAL_STEP_MS);
    const c=colors[i];
    if(c==='red')known[i]=true;
    if(rank[c]>(rank[keyColors[guess[i]]]||0))keyColors[guess[i]]=c;
    row.revealed=i+1;
    render();
  }
  // Leave the fully corrected row visible before the following attempt or result.
  await pause(REVEAL_PAUSE_MS);
  revealing=false;
  if(guess===target||history.length===6){finish(guess===target);return;}
  resetInput();render();
}
function finish(won){ended=true;const points=score(won,history.length,bonus,hints,errors);shareText='Mot Mystère\n🔤 '+target.length+' lettres\n🎯 '+history.length+'/6 tentatives'+(won?'':' — Échec')+'\n🏆 '+points+' points';stats.played++;stats.wins+=Number(won);stats.total+=points;stats.best=Math.max(stats.best,points);stats.streak=won?stats.streak+1:0;stats.record=Math.max(stats.record,stats.streak);try{localStorage.setItem('mot-mystere-stats',JSON.stringify(stats));}catch{}render();modal(won?'Bravo !':'Mot non trouvé',entry.word.toUpperCase()+'\n'+nature(entry.classes)+'\n\n'+(won?'Mot trouvé en '+history.length+' tentative(s)':'Six tentatives utilisées')+'\nBonus voyelles : +'+bonus+'\nIndices : −'+10*hints+'\nLettres non respectées : −'+5*errors ,true);const scoreLine=document.createElement('strong');scoreLine.className='final-score';scoreLine.textContent='Score : '+points+' points';const recordLine=document.createElement('span');recordLine.className='final-record';recordLine.textContent='Record personnel : '+stats.best+' points';$('result').append(scoreLine,recordLine);}
$('hint').onclick=()=>{if(revealing||$('hint').disabled)return;const unknown=known.map((v,i)=>v?-1:i).filter(i=>i>=0);const i=unknown[Math.floor(Math.random()*unknown.length)];known[i]=true;typed[i]='';keyColors[target[i]]='red';hints++;hintRow=history.length;render();};
for(const row of ['AZERTYUIOP','QSDFGHJKLM','WXCVBN']){const div=document.createElement('div');div.className='keys';for(const k of (row==='WXCVBN'?['Backspace',...row,'Enter']:[...row])){const b=document.createElement('button');b.dataset.key=k;b.textContent=k==='Backspace'?'⌫':k==='Enter'?'OK':k;b.disabled=true;if(k.length>1)b.className='wide';b.onclick=()=>input(k);div.append(b);} $('keyboard').append(div);}
document.addEventListener('keydown',e=>{if($('modal').open||$('new-game-dialog').open||e.ctrlKey||e.metaKey||e.altKey||ended||revealing)return;if(e.key==='Enter'&&[ $('restart-title'),$('new') ].includes(document.activeElement))return;const k=e.key.length===1?norm(e.key):e.key;if(/^[A-Z]$/.test(k)||['Enter','Backspace'].includes(k)){e.preventDefault();input(k);}});
$('new').onclick=openNewGame;$('restart-title').onclick=openNewGame;$('close').onclick=()=>$('modal').close();$('again').onclick=openNewGame;$('help').onclick=()=>!revealing&&modal('À propos','Trouve le mot en six tentatives. La première lettre est imposée. Rouge : bien placée. Jaune : présente ailleurs. Gris : absente ou occurrence excédentaire. Les accents sont neutralisés.\n\n100 points au premier essai, puis −10 par tentative supplémentaire. Bonus au premier mot : 3 voyelles différentes +5, 4 +10, 5 +15 (Y exclu). Trois indices maximum par partie, un seul par ligne, −10 points chacun, indisponibles dès qu’il reste deux lettres inconnues. Chaque lettre connue non respectée coûte 5 points. Échec : 0 point.');$('stats').onclick=()=>!revealing&&modal('Statistiques','Parties : '+stats.played+'\nRéussite : '+(stats.played?Math.round(100*stats.wins/stats.played):0)+' %\nScore moyen : '+(stats.played?(stats.total/stats.played).toFixed(1):0)+'\nMeilleur score : '+stats.best+'\nVictoires consécutives : '+stats.streak+'\nRecord de victoires : '+stats.record);
async function load(){try{const [a,b]=await Promise.all([fetch('data/targets.json'),fetch('data/allowed.json')]);if(!a.ok||!b.ok)throw Error('Corpus indisponible');pool=await a.json();allowed=new Set(await b.json());if(!pool.length||!allowed.size)throw Error('Corpus vide');for(const length of [...new Set(pool.map(x=>x.key.length))].sort((a,b)=>a-b)){const option=document.createElement('option');option.value=String(length);option.textContent=length+' lettres';$('word-length').append(option);}$('new').disabled=false;start();}catch(e){$('status').textContent='Impossible de charger les corpus. Réessaie plus tard.';console.error(e);}}
if(typeof module!=='undefined')module.exports={evaluate,score,norm};
load();