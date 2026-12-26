import {day,dayNumber,displayDate,random,localAvailable,read,records} from "./daily/v1/daily.js";
import {prepareDailyDecks,dailyTargetForDate} from "./daily/v2/selection.js";
const DAILY_PREFIX="mot-mystere-daily-v1:";
let gameMode=null,dailyDate=null,dailyPool=null,dailyAllowed=null,dailyLoading=false,dailyRevision=0,externalChange=false;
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
function gameScreen(){
  $('home-screen').hidden=true;$('game-area').hidden=false;$('status').hidden=true;
  $('daily-label').hidden=gameMode!=='daily';
  $('daily-label').textContent=dailyDate?'Défi du '+displayDate(dailyDate):'';
  $('new').setAttribute('aria-label',gameMode==='daily'?'Accueil':'Nouvelle partie');
  $('new-tip').textContent=gameMode==='daily'?'Accueil':'Nouvelle partie';
}
function getDaily(date){try{return read(DAILY_PREFIX+date);}catch{return null;}}
function refreshHome(){
  const date=day(),rec=getDaily(date);
  $('daily-summary').textContent='Défi du '+displayDate(date)+'\n'+(rec?.status==='finished'?'Défi terminé — voir ton résultat.':rec?'Partie en cours — reprendre le défi.':'Un seul mot, six tentatives.');
  $('daily-mode').textContent=rec?.status==='finished'?'Voir le défi du jour':rec?'Reprendre le défi du jour':'Défi du jour';
}
function showHome(message=''){
  gameMode=null;dailyDate=null;ended=true;dailyRevision=0;externalChange=false;
  $('game-area').hidden=true;$('home-screen').hidden=false;
  $('status').textContent=message;$('status').hidden=!message;
  $('free-mode').disabled=!pool.length;
  $('daily-mode').disabled=dailyLoading;
  $('restart-title').disabled=false;
  refreshHome();
}
function snapshot(overrides={}){
  return {date:dailyDate,target,status:ended?'finished':'active',history:history.map(x=>({...x})),known:[...known],typed:[...typed],cursor,hints,hintRow,errors,bonus,keyColors:{...keyColors},...overrides};
}
function persistDaily(overrides={}){
  if(gameMode!=='daily')return true;
  try{
    const previous=getDaily(dailyDate);
    if((previous?.rev||0)!==dailyRevision){externalChange=true;return false;}
    const next={...snapshot(overrides),rev:dailyRevision+1};
    localStorage.setItem(DAILY_PREFIX+dailyDate,JSON.stringify(next));dailyRevision=next.rev;return true;
  }catch{$('message').textContent='Sauvegarde locale indisponible.';return false;}
}
function dailyStats(){
  const list=records(DAILY_PREFIX);
  let result={played:list.length,wins:0,total:0,best:0,streak:0,record:0},last=null;
  for(const rec of list){
    result.wins+=Number(rec.won);result.total+=rec.points;result.best=Math.max(result.best,rec.points);
    if(last!==null&&dayNumber(rec.date)!==last+1)result.streak=0;
    result.streak=rec.won?result.streak+1:0;result.record=Math.max(result.record,result.streak);last=dayNumber(rec.date);
  }
  if(last!==null&&dayNumber(day())>last+1)result.streak=0;
  return result;
}
async function loadDaily(){
  if(dailyPool&&dailyAllowed)return;
  const [a,b]=await Promise.all([fetch('daily/v1/targets.json'),fetch('daily/v1/allowed.json')]);
  if(!a.ok||!b.ok)throw Error('Corpus du défi indisponible');
  const deck=await a.json(),words=await b.json();
  if(!deck.length||!words.length)throw Error('Corpus du défi vide');
  // A fixed, shuffled deck, one entry per date. No repetitions within a cycle.
  dailyPool=prepareDailyDecks(deck);dailyAllowed=new Set(words);
}
async function openDaily(){
  if(dailyLoading||revealing)return;
  if(!localAvailable()){showHome('Le défi nécessite un stockage local disponible.');return;}
  dailyLoading=true;$('free-mode').disabled=true;$('daily-mode').disabled=true;
  $('status').textContent='Chargement du défi…';$('status').hidden=false;
  try{
    await loadDaily();
    const date=day(),selected=dailyTargetForDate(dailyPool,date),previous=getDaily(date);
    gameMode='daily';dailyDate=date;dailyRevision=previous?.rev||0;externalChange=false;
    initializeEntry(selected);
    if(previous){
      if(previous.target!==target)throw Error('Sauvegarde incompatible');
      ({known,typed,history,hints,hintRow,errors,bonus,cursor,keyColors}=previous);
      ended=previous.status==='finished';render();
      if(ended)showResult(previous.won,previous.points);
    }else if(!persistDaily()){
      throw Error('Sauvegarde locale indisponible');
    }
  }catch(e){showHome('Impossible de reprendre le défi. Réessaie.');console.error(e);}
  finally{dailyLoading=false;if(gameMode===null){$('free-mode').disabled=!pool.length;$('daily-mode').disabled=false;}}
}
function returnHome(){
  if(revealing)return;
  if(gameMode==='free'&&!ended&&!confirm('Abandonner la partie en cours ?'))return;
  if($('modal').open)$('modal').close();
  showHome();
}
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
  const selected=choices[Math.floor(Math.random()*choices.length)];used.add(selected.key);
  gameMode='free';dailyDate=null;initializeEntry(selected);return true;}
function initializeEntry(selected){
  entry=selected;target=entry.key;known=Array(target.length).fill(false);known[0]=true;
  history=[];hintRow=-1;hints=errors=bonus=0;ended=false;keyColors={[target[0]]:'red'};
  resetInput();$('message').textContent='';gameScreen();render();
}
let returnToResult=false,startedNew=false,pointerOpener=false;
function openNewGame(event){
  const dialog=$('new-game-dialog');
  if(revealing||!pool.length||dialog.open)return;
  returnToResult=$('modal').open;
  if(returnToResult)$('modal').close();
  startedNew=false;pointerOpener=event?.detail>0;
  $('word-length').value='';
  $('abandon-warning').hidden=ended||gameMode!=='free';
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
function render(){const grid=$('grid');grid.style.setProperty('--n',target.length);grid.style.setProperty('--font','clamp(10px,'+Math.min(6,70/target.length)+'vw,24px)');grid.replaceChildren();for(let r=0;r<6;r++){const line=document.createElement('div');line.className='line';for(let i=0;i<target.length;i++){const cell=document.createElement('div');cell.className='cell';if(history[r]){cell.textContent=history[r].guess[i];if(i<history[r].revealed)cell.classList.add(history[r].colors[i]);}else if(r===history.length&&!ended&&!revealing){cell.textContent=typed[i]||(known[i]?target[i]:'·');if(!typed[i]&&known[i])cell.classList.add('ghost');if(i===cursor)cell.classList.add('active');cell.onclick=()=>{if(i>0){cursor=i;render();if(!persistDaily())showHome('Le défi n’a pas pu être sauvegardé. Reprends-le depuis l’accueil.');}};}line.append(cell);}grid.append(line);}
$('status').hidden=true;$('new').disabled=revealing;$('restart-title').disabled=revealing;$('help').disabled=revealing;$('stats').disabled=revealing;$('hint').disabled=ended||revealing||hints>=3||hintRow===history.length||known.filter(x=>!x).length<=2;for(const b of $('keyboard').querySelectorAll('button')){b.disabled=ended||revealing;b.classList.remove('red','yellow','absent');if(keyColors[b.dataset.key])b.classList.add(keyColors[b.dataset.key]);}}
function input(k){if(!gameMode||ended||revealing)return;$('message').textContent='';if(k==='Enter'){submit();return;}if(k==='Backspace'){if(cursor>1)cursor--;typed[cursor]='';}else if(/^[A-Z]$/.test(k)&&cursor<target.length){typed[cursor++]=k;}render();if(!persistDaily())showHome('Le défi n’a pas pu être sauvegardé. Reprends-le depuis l’accueil.');}
async function submit(){
  if(ended||revealing)return;
  const guess=typed.map((v,i)=>v||(known[i]?target[i]:'')).join('');
  if(guess.length!==target.length){$('message').textContent='Complète le mot.';return;}
  if(!(gameMode==='daily'?dailyAllowed:allowed).has(guess)){$('message').textContent='Mot non reconnu dans le dictionnaire.';return;}
  if(!history.length)bonus=Math.max(0,new Set([...guess].filter(c=>'AEIOU'.includes(c))).size-2)*5;
  errors+=known.filter((v,i)=>v&&guess[i]!==target[i]).length;
  const colors=evaluate(guess,target),rank={absent:1,yellow:2,red:3};
  const row={guess,colors,revealed:0};
  history.push(row);
  const won=guess===target,terminal=won||history.length===6;
  if(gameMode==='daily'){
    const savedKnown=[...known],savedColors={...keyColors};
    for(let i=0;i<colors.length;i++){
      const c=colors[i];
      if(c==='red')savedKnown[i]=true;
      if(rank[c]>(rank[savedColors[guess[i]]]||0))savedColors[guess[i]]=c;
    }
    const savedTyped=Array(target.length).fill('');savedTyped[0]=target[0];
    const completeHistory=history.map(x=>({...x,revealed:x.colors.length}));
    if(!persistDaily({history:completeHistory,known:savedKnown,keyColors:savedColors,typed:savedTyped,cursor:1,
      status:terminal?'finished':'active',...(terminal?{won,points:score(won,history.length,bonus,hints,errors)}:{})})){
      if(externalChange){showHome('Le défi a changé dans un autre onglet. Reprends-le ici.');return;}
      showHome('Le défi n’a pas pu être sauvegardé. Reprends-le depuis l’accueil.');return;
    }
  }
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
  if(externalChange){showHome('Le défi a changé dans un autre onglet. Reprends-le ici.');return;}
  if(guess===target||history.length===6){finish(guess===target);return;}
  resetInput();render();
}
function finish(won){
  ended=true;const points=score(won,history.length,bonus,hints,errors);
  if(gameMode==='free'){
    stats.played++;stats.wins+=Number(won);stats.total+=points;stats.best=Math.max(stats.best,points);
    stats.streak=won?stats.streak+1:0;stats.record=Math.max(stats.record,stats.streak);
    try{localStorage.setItem('mot-mystere-stats',JSON.stringify(stats));}catch{}
  }
  render();showResult(won,points);
}
function showResult(won,points){
  shareText='Mot Mystère'+(dailyDate?' — Défi du '+displayDate(dailyDate):'')+'\n🔤 '+target.length+' lettres\n🎯 '+history.length+'/6 tentatives'+(won?'':' — Échec')+'\n🏆 '+points+' points';
  modal(won?'Bravo !':'Mot non trouvé',entry.word.toUpperCase()+'\n'+nature(entry.classes)+'\n\n'+(won?'Mot trouvé en '+history.length+' tentative(s)':'Six tentatives utilisées')+'\nBonus voyelles : +'+bonus+'\nIndices : −'+10*hints+'\nLettres non respectées : −'+5*errors,true);
  $('again').textContent=gameMode==='daily'?'Accueil':'Nouveau mot';
  const scoreLine=document.createElement('strong');scoreLine.className='final-score';scoreLine.textContent='Score : '+points+' points';
  const recordLine=document.createElement('span');recordLine.className='final-record';recordLine.textContent='Record personnel : '+(gameMode==='daily'?dailyStats().best:stats.best)+' points';
  $('result').append(scoreLine,recordLine);
}
$('hint').onclick=()=>{if(revealing||$('hint').disabled)return;const unknown=known.map((v,i)=>v?-1:i).filter(i=>i>=0);const rng=gameMode==='daily'?random('Mot-Mystere-v1-hint:'+dailyDate+':'+hints):Math.random;const i=unknown[Math.floor(rng()*unknown.length)];known[i]=true;typed[i]='';keyColors[target[i]]='red';hints++;hintRow=history.length;render();if(!persistDaily())showHome('Le défi n’a pas pu être sauvegardé. Reprends-le depuis l’accueil.');};
for(const row of ['AZERTYUIOP','QSDFGHJKLM','WXCVBN']){const div=document.createElement('div');div.className='keys';for(const k of (row==='WXCVBN'?['Backspace',...row,'Enter']:[...row])){const b=document.createElement('button');b.dataset.key=k;b.textContent=k==='Backspace'?'⌫':k==='Enter'?'OK':k;b.disabled=true;if(k.length>1)b.className='wide';b.onclick=()=>input(k);div.append(b);} $('keyboard').append(div);}
document.addEventListener('keydown',e=>{if(!gameMode||$('modal').open||$('new-game-dialog').open||e.ctrlKey||e.metaKey||e.altKey||ended||revealing)return;if(e.key==='Enter'&&[ $('restart-title'),$('new') ].includes(document.activeElement))return;const k=e.key.length===1?norm(e.key):e.key;if(/^[A-Z]$/.test(k)||['Enter','Backspace'].includes(k)){e.preventDefault();input(k);}});
$('free-mode').onclick=openNewGame;$('daily-mode').onclick=openDaily;
$('new').onclick=e=>gameMode==='daily'?returnHome():openNewGame(e);
$('restart-title').onclick=returnHome;
$('close').onclick=()=>$('modal').close();
$('again').onclick=e=>gameMode==='daily'?returnHome():openNewGame(e);
$('help').onclick=()=>!revealing&&modal('À propos','Trouve le mot en six tentatives. La première lettre est imposée. Rouge : bien placée. Jaune : présente ailleurs. Gris : absente ou occurrence excédentaire. Les accents sont neutralisés.\n\n100 points au premier essai, puis −10 par tentative supplémentaire. Bonus au premier mot : 3 voyelles différentes +5, 4 +10, 5 +15 (Y exclu). Trois indices maximum par partie, un seul par ligne, −10 points chacun, indisponibles dès qu’il reste deux lettres inconnues. Chaque lettre connue non respectée coûte 5 points. Échec : 0 point.\n\nLe défi du jour propose le même mot de 5 à 10 lettres à tous les joueurs. Il change à minuit (heure de Paris). Tu peux reprendre une partie inachevée le jour même.');
function statsText(s){return 'Parties : '+s.played+'\nRéussite : '+(s.played?Math.round(100*s.wins/s.played):0)+' %\nScore moyen : '+(s.played?(s.total/s.played).toFixed(1):0)+'\nMeilleur score : '+s.best+'\nVictoires consécutives : '+s.streak+'\nRecord de victoires : '+s.record;}
$('stats').onclick=()=>!revealing&&modal('Statistiques','Jeu libre\n'+statsText(stats)+'\n\nDéfi du jour\n'+statsText(dailyStats()));
setInterval(()=>{if(!gameMode&&!dailyLoading)refreshHome();},1000);
document.addEventListener('visibilitychange',()=>{if(!gameMode&&!dailyLoading)refreshHome();});
window.addEventListener('storage',e=>{
  if(gameMode==='daily'&&e.key===DAILY_PREFIX+dailyDate){
    externalChange=true;
    if(!revealing){if($('modal').open)$('modal').close();showHome('Le défi a changé dans un autre onglet. Reprends-le ici.');}
  }
});
async function load(){try{const [a,b]=await Promise.all([fetch('data/targets.json'),fetch('data/allowed.json')]);if(!a.ok||!b.ok)throw Error('Corpus indisponible');pool=await a.json();allowed=new Set(await b.json());if(!pool.length||!allowed.size)throw Error('Corpus vide');for(const length of [...new Set(pool.map(x=>x.key.length))].sort((a,b)=>a-b)){const option=document.createElement('option');option.value=String(length);option.textContent=length+' lettres';$('word-length').append(option);}showHome();}catch(e){showHome('Impossible de charger le jeu libre. Réessaie plus tard.');console.error(e);}}

load();
