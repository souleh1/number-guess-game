(() => {
"use strict";
const $ = id => document.getElementById(id);
const screens = ["home-screen","snake-screen","maze-screen","guess-home-screen","guess-screen","chess-screen"];
const state = {
 screen:"home", snakeRunning:false, snakeScore:0, snakeBest:0, snakeDirection:"right", snakeNextDirection:"right",
 snakeBody:[], snakeFood:null, mazeRunning:false, mazeStarted:false, mazeLevel:1, mazeMap:[], mazeWidth:17, mazeHeight:15,
 mazeGhostCorners:[], mazeGhostStarts:[], mazeScore:0, mazeBest:0, mazePlayer:[1,1], mazeDirection:"right",
 mazeNextDirection:"right", mazeGhosts:[], mazeGhostPrevious:[], mazeGhostMemory:[], mazeDots:new Set(), mazePowerTiles:new Set(),
 mazeLives:3, mazeOver:false, mazeTicks:0, mazePowerTicks:0,
 guessNumber:null, guessTries:0, guessStartTries:0, guessRange:[1,10], guessDifficulty:"", guessFinished:false
};
const PREFIX="guess0011.arcade";
const randomInt=n=>Math.floor(Math.random()*n);
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const key=p=>`${p[0]},${p[1]}`;
const parseKey=k=>k.split(",").map(Number);
const dirs={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const opposites={up:"down",down:"up",left:"right",right:"left"};
function showScreen(name){
 state.screen=name;
 screens.forEach(id=>$(id).classList.toggle("hidden",id!==`${name}-screen`));
 window.scrollTo({top:0,behavior:"instant"});
}
function loadRecords(){
 try{state.snakeBest=Number(localStorage.getItem(`${PREFIX}.snake_best`)||0);state.mazeBest=Number(localStorage.getItem(`${PREFIX}.maze_best`)||0)}catch(_){}
 updateHomeRecords();
}
function updateHomeRecords(){
 $("snake-home-record").textContent=`بهترین رکورد: ${state.snakeBest}`;
 $("maze-home-record").textContent=`بهترین رکورد: ${state.mazeBest}`;
}
function saveRecord(which,score){
 const field=which==="snake"?"snakeBest":"mazeBest";
 if(score>state[field]){
  state[field]=score;
  try{localStorage.setItem(`${PREFIX}.${which}_best`,String(score))}catch(_){}
  updateHomeRecords();
 }
}
function stopGames(){state.snakeRunning=false;state.mazeRunning=false;}
function goHome(){stopGames();showScreen("home");}
document.querySelectorAll(".back-home").forEach(b=>b.addEventListener("click",goHome));
$("open-snake").addEventListener("click",startSnake);
$("open-maze").addEventListener("click",startMaze);
$("open-guess").addEventListener("click",()=>{stopGames();showScreen("guess-home")});
loadRecords();

/* ---------------- Snake ---------------- */
const snakeCanvas=$("snake-canvas"), snakeCtx=snakeCanvas.getContext("2d");
const SNAKE_SIZE=12,CELL=22,GAP=3,PITCH=25,BOARD=(SNAKE_SIZE-1)*PITCH+CELL;
let snakeLastTime=0,snakeAccumulator=0,snakeAnimFrom=[],snakeAnimTo=[],snakeAnimStart=0,snakeTurnLocked=false,snakeStepsSinceSound=0;
function spawnSnakeFood(){
 const occupied=new Set(state.snakeBody.map(key)),free=[];
 for(let y=0;y<SNAKE_SIZE;y++)for(let x=0;x<SNAKE_SIZE;x++)if(!occupied.has(`${x},${y}`))free.push([x,y]);
 state.snakeFood=free.length?free[randomInt(free.length)]:null;
}
function startSnake(){
 stopGames();showScreen("snake");state.snakeScore=0;state.snakeDirection=state.snakeNextDirection="right";snakeTurnLocked=false;
 state.snakeBody=[[4,6],[3,6],[2,6]];snakeStepsSinceSound=0;spawnSnakeFood();
 $("snake-status").textContent="با کلیدهای جهت‌نما یا دکمه‌ها حرکت کن";$("snake-actions").innerHTML="";
 updateSnakeScore();snakeAnimFrom=state.snakeBody.map(p=>p.slice());snakeAnimTo=state.snakeBody.map(p=>p.slice());
 drawSnake(1);state.snakeRunning=true;snakeLastTime=performance.now();snakeAccumulator=0;requestAnimationFrame(snakeFrame);
}
function updateSnakeScore(){$("snake-score").textContent=`امتیاز: ${state.snakeScore}    |    رکورد: ${state.snakeBest}`;}
function setSnakeDirection(d){
 if(state.screen!=="snake"||snakeTurnLocked)return;
 // A snake may turn at most once per grid step. Compare against its current heading,
 // not the queued direction, so quick key presses cannot queue a 180-degree turn.
 if(d===state.snakeDirection||d===opposites[state.snakeDirection])return;
 state.snakeNextDirection=d;snakeTurnLocked=true;
}
function finishSnake(message){
 window.ArcadeSFX?.play("snake-over");
 state.snakeRunning=false;$("snake-status").textContent=message;$("snake-status").style.color="#FDE68A";
 $("snake-actions").innerHTML='<button class="primary green" id="snake-restart">↻ بازی مجدد</button>';
 $("snake-restart").addEventListener("click",startSnake);saveRecord("snake",state.snakeScore);
}
function snakeStep(){
 state.snakeDirection=state.snakeNextDirection;
 let [x,y]=state.snakeBody[0],d=dirs[state.snakeDirection];x+=d[0];y+=d[1];
 const head=[x,y],eating=state.snakeFood&&same(head,state.snakeFood);
 const collisionBody=eating?state.snakeBody:state.snakeBody.slice(0,-1);
 if(x<0||y<0||x>=SNAKE_SIZE||y>=SNAKE_SIZE||collisionBody.some(p=>same(p,head))){finishSnake("بازی تموم شد! امتیازت ثبت شد.");return;}
 const old=state.snakeBody.map(p=>p.slice());
 state.snakeBody.unshift(head);
 if(eating){state.snakeScore+=10;window.ArcadeSFX?.play("snake-eat");spawnSnakeFood();if(!state.snakeFood){finishSnake("عالیه! تمام صفحه رو پر کردی!");return;}}
 else {state.snakeBody.pop();snakeStepsSinceSound++;if(snakeStepsSinceSound%4===0)window.ArcadeSFX?.play("snake-step");}
 snakeAnimFrom=old;snakeAnimTo=state.snakeBody.map(p=>p.slice());snakeAnimStart=performance.now();
 updateSnakeScore();snakeTurnLocked=false;
}
function drawSnake(progress=1){
 const c=snakeCtx;c.clearRect(0,0,BOARD,BOARD);c.fillStyle="#081326";c.fillRect(0,0,BOARD,BOARD);
 for(let y=0;y<SNAKE_SIZE;y++)for(let x=0;x<SNAKE_SIZE;x++){
  const px=x*PITCH,py=y*PITCH;c.fillStyle="#101D32";roundRect(c,px,py,CELL,CELL,5,true);
  c.fillStyle="#1E3450";roundRect(c,px+1,py+1,CELL-2,1.2,1,true);
 }
 if(state.snakeFood)drawApple(c,state.snakeFood[0]*PITCH,state.snakeFood[1]*PITCH);
 const body=state.snakeBody;
 body.forEach((p,i)=>{
  let from=snakeAnimFrom[i]||p,to=snakeAnimTo[i]||p;
  const x=(from[0]+(to[0]-from[0])*progress)*PITCH,y=(from[1]+(to[1]-from[1])*progress)*PITCH;
  c.save();c.translate(x,y);
  if(i===0)drawSnakeHead(c,state.snakeDirection);else drawSnakeBody(c,i);
  c.restore();
 });
}
function roundRect(c,x,y,w,h,r,fill){c.beginPath();c.roundRect(x,y,w,h,r);if(fill)c.fill();}
function drawApple(c,x,y){
 c.save();c.translate(x,y);c.fillStyle="#EF4444";c.beginPath();c.arc(8.5,13,5.8,0,Math.PI*2);c.arc(14,13,5.8,0,Math.PI*2);c.fill();
 c.strokeStyle="#92400E";c.lineWidth=1.8;c.beginPath();c.moveTo(11.2,7.8);c.lineTo(12.4,3);c.stroke();
 c.fillStyle="#4ADE80";c.beginPath();c.arc(15,5.2,3.1,0,Math.PI*2);c.fill();c.fillStyle="#FCA5A5";c.beginPath();c.arc(6.7,10.3,1.5,0,Math.PI*2);c.fill();c.restore();
}
function drawSnakeBody(c,i){
 c.fillStyle=i%2===0?"#22C55E":"#16A34A";c.beginPath();c.arc(11,11,8.7,0,Math.PI*2);c.fill();
 c.fillStyle="#86EFAC";c.beginPath();c.arc(8,7,2,0,Math.PI*2);c.fill();
 c.strokeStyle="#15803D";c.lineWidth=1;c.beginPath();c.moveTo(6,15);c.lineTo(16,15);c.stroke();
}
function drawSnakeHead(c,d){
 c.fillStyle="#15803D";c.beginPath();c.arc(11,11,9.3,0,Math.PI*2);c.fill();
 const f={
 right:{snout:[16.5,11],eyes:[[9.5,6.3],[9.5,15.7]],pupils:[[10.5,6.3],[10.5,15.7]],nose:[[19,9.5],[19,12.5]],tongue:[[20,11],[22,9.2],[22,12.8]],shine:[7,5]},
 left:{snout:[5.5,11],eyes:[[12.5,6.3],[12.5,15.7]],pupils:[[11.5,6.3],[11.5,15.7]],nose:[[3,9.5],[3,12.5]],tongue:[[2,11],[0,9.2],[0,12.8]],shine:[15,5]},
 up:{snout:[11,5.5],eyes:[[6.3,12.5],[15.7,12.5]],pupils:[[6.3,11.5],[15.7,11.5]],nose:[[9.5,3],[12.5,3]],tongue:[[11,2],[9.2,0],[12.8,0]],shine:[5,15]},
 down:{snout:[11,16.5],eyes:[[6.3,9.5],[15.7,9.5]],pupils:[[6.3,10.5],[15.7,10.5]],nose:[[9.5,19],[12.5,19]],tongue:[[11,20],[9.2,22],[12.8,22]],shine:[5,7]}
 }[d];
 c.fillStyle="#22C55E";c.beginPath();c.arc(...f.snout,4.4,0,Math.PI*2);c.fill();c.fillStyle="#86EFAC";c.beginPath();c.arc(...f.shine,2.1,0,Math.PI*2);c.fill();
 f.eyes.forEach((p,i)=>{c.fillStyle="#FFF";c.beginPath();c.arc(...p,2.25,0,Math.PI*2);c.fill();c.fillStyle="#052E16";c.beginPath();c.arc(...f.pupils[i],1.05,0,Math.PI*2);c.fill();});
 c.fillStyle="#14532D";f.nose.forEach(p=>{c.beginPath();c.arc(...p,.75,0,Math.PI*2);c.fill();});
 c.strokeStyle="#FB7185";c.lineWidth=1.4;c.beginPath();c.moveTo(...f.tongue[0]);c.lineTo(...f.tongue[1]);c.moveTo(...f.tongue[0]);c.lineTo(...f.tongue[2]);c.stroke();
}
function snakeFrame(now){
 if(!state.snakeRunning||state.screen!=="snake")return;
 let dt=Math.min(100,now-snakeLastTime);snakeLastTime=now;snakeAccumulator+=dt;
 while(snakeAccumulator>=190&&state.snakeRunning){snakeAccumulator-=190;snakeStep();}
 const p=snakeAnimStart?Math.min(1,(now-snakeAnimStart)/165):1;drawSnake(p);
 requestAnimationFrame(snakeFrame);
}
document.querySelectorAll("[data-dir]").forEach(b=>b.addEventListener("click",()=>setSnakeDirection(b.dataset.dir)));

/* ---------------- Pac-Man maze ---------------- */
const BASE_W=17,BASE_H=15,MAX_LEVEL=10,GHOST_COLORS=["#F87171","#60A5FA","#F0ABFC","#FB923C"];
const mazeCanvas=$("maze-canvas"),mctx=mazeCanvas.getContext("2d");
let tile=18,mazeLastTime=0,mazeAccumulator=0,mazeDistanceCache=new Map();
let mazeStaticCanvas=null,mazeStaticContext=null,mazeItemsCanvas=null,mazeItemsContext=null,mazeAnimFromPlayer=[1,1],mazeAnimToPlayer=[1,1];
let mazeAnimFromGhosts=[],mazeAnimToGhosts=[],mazeAnimStart=0,mazeAnimDuration=180;
let mazeGhostTeleports=[],mazeFinishMessage="";
let mazeCanvasWidth=0,mazeCanvasHeight=0,mazeCanvasDpr=1;
function mazeWall(x,y){return x<0||y<0||y>=state.mazeMap.length||x>=state.mazeMap[0].length||state.mazeMap[y][x]==="#";}
function mazeNeighbors(pos){const [x,y]=pos;return [[0,-1],[0,1],[-1,0],[1,0]].map(([dx,dy])=>[x+dx,y+dy]).filter(p=>!mazeWall(...p));}
function nearestFloor(target,excluded=new Set()){
 const floors=[];for(let y=0;y<state.mazeHeight;y++)for(let x=0;x<state.mazeWidth;x++)if(!mazeWall(x,y)&&!excluded.has(key([x,y])))floors.push([x,y]);
 if(!floors.length)return [1,1];return floors.reduce((a,b)=>Math.abs(b[0]-target[0])+Math.abs(b[1]-target[1])<Math.abs(a[0]-target[0])+Math.abs(a[1]-target[1])?b:a);
}
function generateMaze(level){
 mazeDistanceCache.clear();const w=BASE_W+(level-1)*2,h=BASE_H+(level-1)*2;
 const grid=Array.from({length:h},()=>Array(w).fill("#"));grid[1][1]=".";
 const stack=[[1,1]];
 while(stack.length){const [x,y]=stack[stack.length-1],choices=[];
  for(const [dx,dy] of [[0,-2],[0,2],[-2,0],[2,0]]){const nx=x+dx,ny=y+dy;if(nx>=1&&nx<w-1&&ny>=1&&ny<h-1&&grid[ny][nx]==="#")choices.push([nx,ny,dx,dy]);}
  if(choices.length){const [nx,ny,dx,dy]=choices[randomInt(choices.length)];grid[y+dy/2][x+dx/2]=".";grid[ny][nx]=".";stack.push([nx,ny]);}else stack.pop();
 }
 const loops=[];for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)if(grid[y][x]==="#"){if((grid[y][x-1]==="."&&grid[y][x+1]===".")||(grid[y-1][x]==="."&&grid[y+1][x]==="."))loops.push([x,y]);}
 for(let i=loops.length-1;i>0;i--){const j=randomInt(i+1);[loops[i],loops[j]]=[loops[j],loops[i]];}
 const loopCount=Math.min(loops.length,Math.floor(loops.length*(.07+level*.012)));loops.slice(0,loopCount).forEach(([x,y])=>grid[y][x]=".");
 state.mazeWidth=w;state.mazeHeight=h;state.mazeMap=grid.map(row=>row.join(""));
 const targets=[[w-2,1],[1,h-2],[w-2,h-2],[Math.floor(w/2),Math.floor(h/2)]],excluded=new Set(["1,1"]),starts=[];
 for(const t of targets){const p=nearestFloor(t,excluded);starts.push(p);excluded.add(key(p));}
 state.mazePlayer=[1,1];state.mazeDirection=state.mazeNextDirection="right";state.mazeGhosts=starts.map(p=>p.slice());state.mazeGhostPrevious=starts.map(()=>null);
 state.mazeGhostCorners=targets.map(t=>nearestFloor(t));
 resetMazeGhostMemory();
 state.mazeDots=new Set();for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(grid[y][x]==="."&&!(x===1&&y===1)&&!starts.some(p=>p[0]===x&&p[1]===y))state.mazeDots.add(`${x},${y}`);
 const powerTargets=[[w-2,1],[1,h-2],[w-2,h-2],[1,1+Math.floor(h/2)]],power=new Set();
 for(const target of powerTargets){const p=nearestFloor(target,new Set(["1,1",...starts.map(key),...power]));if(!same(p,[1,1])&&!starts.some(s=>same(s,p))){power.add(key(p));state.mazeDots.delete(key(p));}}
 state.mazePowerTiles=power;state.mazePowerTicks=0;
}
function distanceMap(target){
 target=nearestFloor(target);const k=key(target);if(mazeDistanceCache.has(k))return mazeDistanceCache.get(k);
 const distances=new Map([[k,0]]),queue=[target];let head=0;
 while(head<queue.length){const current=queue[head++],d=distances.get(key(current));for(const n of mazeNeighbors(current)){const nk=key(n);if(!distances.has(nk)){distances.set(nk,d+1);queue.push(n);}}}
 if(mazeDistanceCache.size>=24)mazeDistanceCache.delete(mazeDistanceCache.keys().next().value);mazeDistanceCache.set(k,distances);return distances;
}

/* ---------------- Pac-Man ghost vision and memory ----------------
   Each ghost has independent knowledge. A ghost can spot Pac-Man only when
   the player is within range and visible along a clear horizontal/vertical
   corridor. If sight is lost, it searches the last seen tile briefly, then
   returns to independent patrol behavior.
*/
const MAZE_GHOST_VISION_RANGE=7;
const MAZE_GHOST_SEARCH_STEPS=5;

function resetMazeGhostMemory(index){
 const fresh=()=>({mode:"patrol",lastSeen:null,searchTicks:0});
 if(Number.isInteger(index)){
  state.mazeGhostMemory[index]=fresh();
  return;
 }
 state.mazeGhostMemory=state.mazeGhosts.map(()=>fresh());
}

function mazeHasLineOfSight(from,to){
 const dx=to[0]-from[0],dy=to[1]-from[1];
 // In this tile-based maze, sight travels through straight open corridors.
 if(dx!==0&&dy!==0)return false;
 const steps=Math.abs(dx)+Math.abs(dy);
 if(steps===0)return true;
 const sx=Math.sign(dx),sy=Math.sign(dy);
 for(let step=1;step<steps;step++){
  if(mazeWall(from[0]+sx*step,from[1]+sy*step))return false;
 }
 return true;
}

function mazeCanSeePlayer(ghost,player){
 const distance=distanceMap(ghost).get(key(player));
 return distance!==undefined&&
        distance<=MAZE_GHOST_VISION_RANGE&&
        mazeHasLineOfSight(ghost,player);
}

function prepareMazeCanvas(){
 const w=state.mazeWidth,h=state.mazeHeight;
 const available=Math.max(280,Math.min(520,(window.innerWidth||560)-38));
 tile=Math.max(8,Math.min(19,available/w,520/h));
 const bw=w*tile,bh=h*tile,dpr=Math.min(window.devicePixelRatio||1,2);
 mazeCanvasWidth=bw;mazeCanvasHeight=bh;mazeCanvasDpr=dpr;
 mazeCanvas.width=Math.round(bw*dpr);mazeCanvas.height=Math.round(bh*dpr);
 mazeCanvas.style.width=`${bw}px`;mazeCanvas.style.height=`${bh}px`;
 mazeStaticCanvas=document.createElement('canvas');
 mazeStaticCanvas.width=mazeCanvas.width;mazeStaticCanvas.height=mazeCanvas.height;
 mazeStaticContext=mazeStaticCanvas.getContext('2d');
 mazeStaticContext.setTransform(dpr,0,0,dpr,0,0);
 const c=mazeStaticContext;
 c.fillStyle="#070D1B";c.fillRect(0,0,bw,bh);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(state.mazeMap[y][x]==="#"){
  const px=x*tile,py=y*tile;c.fillStyle="#173B75";roundRect(c,px+.6,py+.6,tile-1.2,tile-1.2,tile*.22,true);
  c.strokeStyle="#4B78BC";c.lineWidth=1.1;c.beginPath();c.moveTo(px+2,py+2);c.lineTo(px+tile-3,py+2);c.stroke();
  c.strokeStyle="#315A98";c.lineWidth=1;c.beginPath();c.moveTo(px+2,py+2);c.lineTo(px+2,py+tile-3);c.stroke();
 }
 buildMazeItemsLayer();
}
function buildMazeItemsLayer(){
 if(!mazeCanvasWidth||!mazeCanvasHeight)return;
 mazeItemsCanvas=document.createElement('canvas');
 mazeItemsCanvas.width=Math.round(mazeCanvasWidth*mazeCanvasDpr);
 mazeItemsCanvas.height=Math.round(mazeCanvasHeight*mazeCanvasDpr);
 mazeItemsContext=mazeItemsCanvas.getContext('2d');
 mazeItemsContext.setTransform(mazeCanvasDpr,0,0,mazeCanvasDpr,0,0);
 const c=mazeItemsContext;
 c.clearRect(0,0,mazeCanvasWidth,mazeCanvasHeight);
 state.mazeDots.forEach(k=>{
  const [x,y]=parseKey(k);c.fillStyle="#FDE68A";c.beginPath();
  c.arc((x+.5)*tile,(y+.5)*tile,Math.max(1.7,tile*.095),0,Math.PI*2);c.fill();
 });
 state.mazePowerTiles.forEach(k=>{
  const [x,y]=parseKey(k),cx=(x+.5)*tile,cy=(y+.5)*tile;
  c.fillStyle="#7C3AED";c.beginPath();c.arc(cx,cy,tile*.3,0,Math.PI*2);c.fill();
  c.fillStyle="#FDE68A";c.beginPath();c.arc(cx,cy,tile*.17,0,Math.PI*2);c.fill();
 });
}
function drawMaze(now=performance.now()){
 if(!mazeStaticCanvas||!mazeCtxReady())return;
 const c=mctx;c.setTransform(mazeCanvasDpr,0,0,mazeCanvasDpr,0,0);
 c.clearRect(0,0,mazeCanvasWidth,mazeCanvasHeight);c.drawImage(mazeStaticCanvas,0,0,mazeCanvasWidth,mazeCanvasHeight);
 if(mazeItemsCanvas)c.drawImage(mazeItemsCanvas,0,0,mazeCanvasWidth,mazeCanvasHeight);
 const progress=mazeAnimDuration>0?Math.max(0,Math.min(1,(now-mazeAnimStart)/mazeAnimDuration)):1;
 // Pac-Man moves at a steady speed through the whole tile interval. Smoothstep
 // would slow him down at every cell edge, making the motion look like hopping.
 const player=interpolateCell(mazeAnimFromPlayer,mazeAnimToPlayer,progress);
 const ghostProgress=easeInOut(progress);
 state.mazeGhosts.forEach((p,i)=>{
  const teleport=mazeGhostTeleports[i];
  if(teleport){
   const t=(now-teleport.startedAt)/teleport.duration;
   if(t<1){drawGhostTeleport(c,teleport,i,state.mazePowerTicks>0,Math.max(0,t));return;}
   mazeGhostTeleports[i]=null;
  }
  const from=mazeAnimFromGhosts[i]||p,to=mazeAnimToGhosts[i]||p,pos=interpolateCell(from,to,ghostProgress);
  drawGhost(c,pos[0]*tile,pos[1]*tile,i,state.mazePowerTicks>0);
 });
 drawPacman(c,player[0]*tile,player[1]*tile,state.mazeDirection,now);
 if(mazeFinishMessage)drawMazeFinishOverlay(c,mazeFinishMessage);
}
function mazeCtxReady(){return !!mctx&&!!mazeStaticCanvas;}
function interpolateCell(from,to,t){return [from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];}
function easeInOut(t){return t*t*(3-2*t);}
function drawPacman(c,x,y,d,now){
 const s=tile,center=s/2,r=s*.43;
 const facing={right:0,left:Math.PI,up:-Math.PI/2,down:Math.PI/2}[d]??0;
 const pulse=(Math.sin(now*.012)+1)/2;
 const mouthHalfAngle=.035+pulse*.48;
 c.fillStyle="#FACC15";
 c.beginPath();c.moveTo(x+center,y+center);
 c.arc(x+center,y+center,r,facing+mouthHalfAngle,facing-mouthHalfAngle+Math.PI*2,false);
 c.closePath();c.fill();
 const eye={right:[center+s*.02,center-s*.22],left:[center-s*.02,center-s*.22],up:[center+s*.20,center-s*.02],down:[center+s*.20,center+s*.04]}[d];
 c.fillStyle="#7C4A05";c.beginPath();c.arc(x+eye[0],y+eye[1],Math.max(1.1,s*.055),0,Math.PI*2);c.fill();
}
function drawGhost(c,x,y,index,frightened,alpha=1,scale=1){
 const s=tile,color=frightened?"#60A5FA":GHOST_COLORS[index];
 c.save();c.globalAlpha*=alpha;c.translate(x+s*.5,y+s*.5);c.scale(scale,scale);c.translate(-x-s*.5,-y-s*.5);
 c.fillStyle=color;
 c.beginPath();c.arc(x+s*.5,y+s*.43,s*.4,Math.PI,0);c.lineTo(x+s*.92,y+s*.76);c.arc(x+s*.78,y+s*.76,s*.15,0,Math.PI);c.arc(x+s*.5,y+s*.76,s*.15,0,Math.PI);c.arc(x+s*.22,y+s*.76,s*.15,0,Math.PI);c.closePath();c.fill();
 const eyeColor=frightened?"#E0F2FE":"#FFF",pupil=frightened?"#1D4ED8":"#1E3A8A";
 for(const ex of [s*.36,s*.64]){c.fillStyle=eyeColor;c.beginPath();c.arc(x+ex,y+s*.43,s*.15,0,Math.PI*2);c.fill();c.fillStyle=pupil;c.beginPath();c.arc(x+ex+s*.035,y+s*.45,s*.065,0,Math.PI*2);c.fill();}
 if(frightened){c.fillStyle="#0F2A5B";c.beginPath();c.arc(x+s*.5,y+s*.72,s*.055,0,Math.PI*2);c.fill();}
 c.restore();
}
function drawTeleportRing(c,pos,progress,arriving){
 const cx=(pos[0]+.5)*tile,cy=(pos[1]+.5)*tile;
 const spread=arriving?1-progress:progress;
 const alpha=(arriving?progress:1-progress)*.72;
 const radius=tile*(.20+spread*.62);
 c.save();c.globalAlpha=alpha;c.strokeStyle="#A5F3FC";c.lineWidth=Math.max(1.2,tile*.065);
 c.shadowColor="#60A5FA";c.shadowBlur=tile*.45;c.beginPath();c.arc(cx,cy,radius,0,Math.PI*2);c.stroke();
 c.shadowBlur=0;c.lineWidth=Math.max(1,tile*.035);c.strokeStyle="#C4B5FD";c.beginPath();c.arc(cx,cy,radius*.68,0,Math.PI*2);c.stroke();c.restore();
}
function drawGhostTeleport(c,teleport,index,frightened,progress){
 const split=.46;
 if(progress<split){
  const t=easeInOut(progress/split),alpha=1-t,scale=1-t*.48;
  drawTeleportRing(c,teleport.from,progress/split,false);
  drawGhost(c,teleport.from[0]*tile,teleport.from[1]*tile,index,frightened,alpha,scale);
 }else{
  const t=easeInOut((progress-split)/(1-split)),alpha=t,scale=.52+t*.48;
  drawTeleportRing(c,teleport.to,(progress-split)/(1-split),true);
  drawGhost(c,teleport.to[0]*tile,teleport.to[1]*tile,index,frightened,alpha,scale);
 }
}
function drawMazeFinishOverlay(c,message){
 const w=mazeCanvasWidth,h=mazeCanvasHeight,pad=14,panelW=Math.min(w-pad*2,340),panelH=104,x=(w-panelW)/2,y=(h-panelH)/2;
 c.save();c.fillStyle="rgba(3,8,20,.62)";c.fillRect(0,0,w,h);
 c.fillStyle="rgba(15,27,48,.96)";c.beginPath();c.roundRect(x,y,panelW,panelH,16);c.fill();
 c.strokeStyle="#647FA9";c.lineWidth=1.5;c.stroke();
 c.direction="rtl";c.textAlign="center";c.textBaseline="middle";c.font=`700 ${Math.max(14,Math.min(19,tile*.9))}px Vazirmatn, sans-serif`;
 const words=message.split(" "),lines=[];let line="";
 for(const word of words){const test=line?`${line} ${word}`:word;if(c.measureText(test).width>panelW-30&&line){lines.push(line);line=word;}else line=test;}
 if(line)lines.push(line);const shown=lines.slice(0,2),lineHeight=25,startY=h/2-(shown.length-1)*lineHeight/2;
 c.fillStyle="#FDE68A";shown.forEach((part,i)=>c.fillText(part,w/2,startY+i*lineHeight,panelW-24));c.restore();
}
function updateMazeLabels(){
 $("maze-score").textContent=`امتیاز: ${state.mazeScore}   |   رکورد: ${state.mazeBest}`;
 $("maze-lives").textContent=state.mazeLives>0?"❤️ ".repeat(state.mazeLives):"بدون جان باقی‌مانده";
 $("maze-level").textContent=`مرحله ${state.mazeLevel} از ${MAX_LEVEL}`;
}
function startMaze(){
 stopGames();showScreen("maze");state.mazeScore=0;state.mazeLives=3;state.mazeOver=false;state.mazeRunning=false;state.mazeStarted=false;state.mazeTicks=0;state.mazeLevel=1;
 generateMaze(1);state.mazeGhostStarts=state.mazeGhosts.map(p=>p.slice());
 prepareMazeCanvas();mazeAnimFromPlayer=state.mazePlayer.slice();mazeAnimToPlayer=state.mazePlayer.slice();mazeAnimFromGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimToGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimStart=performance.now();
 mazeGhostTeleports=state.mazeGhosts.map(()=>null);mazeFinishMessage="";$("maze-actions").innerHTML="";
 drawMaze();updateMazeLabels();
}
function requestMazeDirection(direction){
 if(state.screen!=="maze"||state.mazeOver)return;
 if(!state.mazeStarted){
  const [dx,dy]=dirs[direction], [px,py]=state.mazePlayer;
  if(mazeWall(px+dx,py+dy))return;
  state.mazeStarted=true;state.mazeRunning=true;
  mazeLastTime=performance.now();mazeAccumulator=0;requestAnimationFrame(mazeFrame);
 }
 state.mazeNextDirection=direction;
}
document.querySelectorAll("[data-maze-dir]").forEach(b=>b.addEventListener("click",()=>requestMazeDirection(b.dataset.mazeDir)));
function moveGhosts(){
 const player=state.mazePlayer,[px,py]=player;
 const level=state.mazeLevel;
 const scatter=(state.mazeTicks%Math.max(48,150-level*5))<30;
 const newGhosts=[],newPrevious=[];
 const red=state.mazeGhosts[0]||player;

 state.mazeGhosts.forEach((ghost,index)=>{
  const previous=state.mazeGhostPrevious[index];
  const teleport=mazeGhostTeleports[index];
  if(teleport&&performance.now()-teleport.startedAt<teleport.duration){
   newGhosts.push(ghost);newPrevious.push(previous);return;
  }
  if(teleport)mazeGhostTeleports[index]=null;

  let options=mazeNeighbors(ghost);
  if(options.length>1&&previous&&options.some(p=>same(p,previous))){
   options=options.filter(p=>!same(p,previous));
  }
  if(!options.length){newGhosts.push(ghost);newPrevious.push(previous);return;}

  let memory=state.mazeGhostMemory[index];
  if(!memory){
   memory={mode:"patrol",lastSeen:null,searchTicks:0};
   state.mazeGhostMemory[index]=memory;
  }

  // Keep the original frightened behavior. While powered, ghosts flee and
  // discard old pursuit information instead of retaining a stale target.
  if(state.mazePowerTicks>0){
   memory.mode="patrol";
   memory.lastSeen=null;
   memory.searchTicks=0;
   const distances=options.map(p=>Math.abs(p[0]-px)+Math.abs(p[1]-py));
   const far=Math.max(...distances);
   const candidates=options.filter((p,i)=>distances[i]===far);
   const choice=candidates[randomInt(candidates.length)];
   newGhosts.push(choice);newPrevious.push(ghost);return;
  }

  const seesPlayer=mazeCanSeePlayer(ghost,player);
  if(seesPlayer){
   memory.mode="chase";
   memory.lastSeen=player.slice();
   memory.searchTicks=MAZE_GHOST_SEARCH_STEPS;
  }else if(memory.mode==="chase"){
   // Visual contact was broken. Only the last observed tile remains known.
   memory.mode="search";
   memory.searchTicks=MAZE_GHOST_SEARCH_STEPS;
  }

  let target=null;
  let finishSearch=false;

  if(memory.mode==="chase"){
   // The live player position is used only while this ghost can see Pac-Man.
   // Preserve the four ghosts' different chase styles.
   if(index===0){
    target=player;
   }else if(index===1){
    const [dx,dy]=dirs[state.mazeDirection];
    target=[px+dx*3,py+dy*3];
   }else if(index===2){
    target=[px+2*(px-red[0]),py+2*(py-red[1])];
   }else{
    const pathDistance=distanceMap(ghost).get(key(player))??9999;
    target=pathDistance<=2?state.mazeGhostCorners[index]:player;
   }
  }else if(memory.mode==="search"){
   if(!memory.lastSeen||same(ghost,memory.lastSeen)||memory.searchTicks<=0){
    memory.mode="patrol";
    memory.lastSeen=null;
    memory.searchTicks=0;
   }else{
    target=memory.lastSeen.slice();
    memory.searchTicks--;
    if(memory.searchTicks<=0)finishSearch=true;
   }
  }

  if(!target){
   if(scatter){
    // During scatter, each ghost returns to its own corner.
    target=state.mazeGhostCorners[index];
   }else{
    // No current sight and no useful trail: patrol without reading Pac-Man's
    // live coordinates. Ghosts keep moving and avoid immediately reversing.
    const choice=options[randomInt(options.length)];
    newGhosts.push(choice);newPrevious.push(ghost);return;
   }
  }

  const map=distanceMap(target);
  const best=Math.min(...options.map(p=>map.get(key(p))??9999));
  const candidates=options.filter(p=>(map.get(key(p))??9999)===best);
  const choice=Math.random()<.18?options[randomInt(options.length)]:candidates[randomInt(candidates.length)];
  newGhosts.push(choice);newPrevious.push(ghost);

  if(finishSearch){
   memory.mode="patrol";
   memory.lastSeen=null;
   memory.searchTicks=0;
  }
 });

 state.mazeGhosts=newGhosts;
 state.mazeGhostPrevious=newPrevious;
}
function resetMazePositions(){
 state.mazePlayer=[1,1];state.mazeDirection=state.mazeNextDirection="right";state.mazeGhosts=state.mazeGhostStarts.map(p=>p.slice());state.mazeGhostPrevious=state.mazeGhosts.map(()=>null);mazeGhostTeleports=state.mazeGhosts.map(()=>null);
 resetMazeGhostMemory();
 mazeAnimFromPlayer=state.mazePlayer.slice();mazeAnimToPlayer=state.mazePlayer.slice();mazeAnimFromGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimToGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimStart=performance.now();
}
function finishMaze(message){
 window.ArcadeSFX?.play(message.includes("تبریک") ? "pacman-level" : "pacman-over");
 state.mazeOver=true;state.mazeRunning=false;mazeFinishMessage=message;
 $("maze-actions").innerHTML='<button class="primary green" id="maze-restart">↻ بازی مجدد</button>';$("maze-restart").addEventListener("click",startMaze);saveRecord("maze",state.mazeScore);
}
function handleMazeCollision(){
 const player=state.mazePlayer,hit=[],now=performance.now();
 state.mazeGhosts.forEach((g,i)=>{
  const teleport=mazeGhostTeleports[i],isTeleporting=teleport&&now-teleport.startedAt<teleport.duration;
  if(!isTeleporting&&same(g,player))hit.push(i);
 });
 if(!hit.length)return false;
 if(state.mazePowerTicks>0){
  window.ArcadeSFX?.play("pacman-ghost");
  hit.forEach(i=>{
   const from=state.mazeGhosts[i].slice(),to=state.mazeGhostStarts[i].slice();
   state.mazeScore+=200;state.mazeGhosts[i]=to.slice();state.mazeGhostPrevious[i]=null;
   resetMazeGhostMemory(i);
   mazeGhostTeleports[i]={from,to,startedAt:now,duration:560};
  });
  mazeAnimFromGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimToGhosts=state.mazeGhosts.map(p=>p.slice());updateMazeLabels();return false;
 }
 window.ArcadeSFX?.play("pacman-hit");
 state.mazeLives--;if(state.mazeLives<=0){finishMaze("ارواح گیرت انداختند! بازی تمام شد.");return true;}
 resetMazePositions();drawMaze();updateMazeLabels();return false;
}
function loadMazeLevel(level){
 generateMaze(level);state.mazeGhostStarts=state.mazeGhosts.map(p=>p.slice());prepareMazeCanvas();mazeGhostTeleports=state.mazeGhosts.map(()=>null);
 mazeAnimFromPlayer=state.mazePlayer.slice();mazeAnimToPlayer=state.mazePlayer.slice();mazeAnimFromGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimToGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimStart=performance.now();
 $("maze-level").textContent=`مرحله ${level} از ${MAX_LEVEL}`;drawMaze();updateMazeLabels();
}
function advanceMazeLevel(){
 if(state.mazeLevel>=MAX_LEVEL){finishMaze("تبریک! هر ۱۰ مرحله را کامل کردی! 🏆");return;}
 const next=state.mazeLevel+1;window.ArcadeSFX?.play("pacman-level");state.mazeLevel=next;state.mazeLives=3;loadMazeLevel(next);
}
function stepSecondsForLevel(level){return Math.max(.105,.215-(level-1)*.0105);}
function mazeStep(){
 const previousPlayer=state.mazePlayer.slice(),previousGhosts=state.mazeGhosts.map(p=>p.slice());
 const level=state.mazeLevel;state.mazeTicks++;
 let [px,py]=state.mazePlayer,[qx,qy]=dirs[state.mazeNextDirection];
 if(!mazeWall(px+qx,py+qy))state.mazeDirection=state.mazeNextDirection;
 const [dx,dy]=dirs[state.mazeDirection],next=[px+dx,py+dy];if(!mazeWall(...next))state.mazePlayer=next;
 let collected=false,k=key(state.mazePlayer);
 if(state.mazeDots.has(k)){state.mazeDots.delete(k);state.mazeScore+=10;window.ArcadeSFX?.play("pacman-dot");collected=true;}
 if(state.mazePowerTiles.has(k)){state.mazePowerTiles.delete(k);state.mazeScore+=50;state.mazePowerTicks=32+level;window.ArcadeSFX?.play("pacman-power");collected=true;}
 const ghostEvery=Math.max(1,3-Math.floor((level-1)/4));if(state.mazeTicks%ghostEvery===0)moveGhosts();
 if(state.mazePowerTicks>0)state.mazePowerTicks--;
 mazeAnimFromPlayer=previousPlayer;mazeAnimToPlayer=state.mazePlayer.slice();
 mazeAnimFromGhosts=previousGhosts;mazeAnimToGhosts=state.mazeGhosts.map(p=>p.slice());
 mazeAnimStart=performance.now();mazeAnimDuration=stepSecondsForLevel(level)*1000;
 if(collected){buildMazeItemsLayer();updateMazeLabels();}
}
function mazeFrame(now){
 if(!state.mazeRunning||state.screen!=="maze"||state.mazeOver)return;
 const stepSeconds=stepSecondsForLevel(state.mazeLevel),dt=Math.min(100,now-mazeLastTime);mazeLastTime=now;mazeAccumulator+=dt;
 while(mazeAccumulator>=stepSeconds*1000&&state.mazeRunning){mazeAccumulator-=stepSeconds*1000;mazeStep();if(handleMazeCollision())break;
  if(!state.mazeDots.size&&!state.mazePowerTiles.size&&!state.mazeOver){advanceMazeLevel();if(state.mazeOver)break;}
 }
 drawMaze(now);
 if(state.mazeRunning)requestAnimationFrame(mazeFrame);
}
let resizeTimer=0;
window.addEventListener("resize",()=>{
 if(state.screen!=="maze")return;
 clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{
  prepareMazeCanvas();
  mazeAnimFromPlayer=state.mazePlayer.slice();mazeAnimToPlayer=state.mazePlayer.slice();mazeAnimFromGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimToGhosts=state.mazeGhosts.map(p=>p.slice());mazeAnimStart=performance.now();drawMaze();
 },120);
});

/* ---------------- Guess Number ---------------- */
const levels={easy:{tries:3,low:1,high:10,name:"راحت"},medium:{tries:5,low:1,high:100,name:"متوسط"},hard:{tries:10,low:1,high:1000,name:"سخت"}};
function persianNumber(n){return String(n).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[Number(d)]);}
document.querySelectorAll("[data-level]").forEach(b=>b.addEventListener("click",()=>startGuess(b.dataset.level)));
function startGuess(levelKey){
 stopGames();const cfg=levels[levelKey];state.screen="guess";state.guessTries=state.guessStartTries=cfg.tries;state.guessRange=[cfg.low,cfg.high];state.guessDifficulty=cfg.name;state.guessNumber=cfg.low+randomInt(cfg.high-cfg.low+1);state.guessFinished=false;
 showScreen("guess");$("guess-difficulty").textContent=cfg.name;$("guess-range").textContent=`${persianNumber(cfg.low)} تا ${persianNumber(cfg.high)}`;$("guess-tries").textContent=persianNumber(cfg.tries);
 $("guess-result").textContent="";$("guess-result").style.color="#CBD5E1";$("guess-input").disabled=false;$("guess-input").value="";$("guess-actions").innerHTML="";$("guess-submit").disabled=false;
 setTimeout(()=>$("guess-input").focus(),80);
}
$("guess-form").addEventListener("submit",e=>{
 e.preventDefault();if(state.guessFinished)return;
 const input=$("guess-input"),raw=input.value.trim(),guess=Number(raw),[low,high]=state.guessRange,result=$("guess-result");
 if(raw===""||! /^[+-]?\d+$/.test(raw)||!Number.isInteger(guess)){result.textContent="لطفاً یک عدد معتبر وارد کن.";result.style.color="#FB7185";input.focus();return;}
 if(guess<low||guess>high){result.textContent=`عدد باید بین ${low} تا ${high} باشد.`;result.style.color="#FB7185";input.focus();return;}
 if(guess!==state.guessNumber){
  state.guessTries--;$("guess-tries").textContent=persianNumber(state.guessTries);
  if(state.guessTries===0){state.guessFinished=true;result.textContent=`فرصت‌ها تمام شد! عدد مخفی ${state.guessNumber} بود.`;result.style.color="#FB7185";finishGuess();}
  else if(guess<state.guessNumber){result.textContent=`عدد مخفی بزرگ‌تر است!\n${state.guessTries} فرصت باقی مانده.`;result.style.color="#FBBF24";}
  else{result.textContent=`عدد مخفی کوچک‌تر است!\n${state.guessTries} فرصت باقی مانده.`;result.style.color="#FBBF24";}
 }else{state.guessFinished=true;result.textContent="آفرین! درست حدس زدی! 🎉";result.style.color="#34D399";finishGuess();}
 input.value="";if(!state.guessFinished)input.focus();
});
function finishGuess(){
 $("guess-input").disabled=true;$("guess-submit").disabled=true;
 $("guess-actions").innerHTML='<button class="primary green" id="guess-restart">↻ بازی مجدد</button>';
 $("guess-restart").addEventListener("click",()=>startGuess(Object.keys(levels).find(k=>levels[k].name===state.guessDifficulty)));
}

/* Keyboard controls */
document.addEventListener("keydown",e=>{
 const keyName=e.key.toLowerCase(),direction={"arrowup":"up","w":"up","arrowdown":"down","s":"down","arrowleft":"left","a":"left","arrowright":"right","d":"right"}[keyName];
 if(!direction)return;
 if(state.screen==="snake"){e.preventDefault();setSnakeDirection(direction);}
 else if(state.screen==="maze"){e.preventDefault();requestMazeDirection(direction);}
});
/* Telegram Mini App integration is optional: this page also works in a normal browser. */
try{
 if(window.Telegram&&window.Telegram.WebApp){
  const webApp=window.Telegram.WebApp;webApp.ready();webApp.expand();
  if(webApp.setHeaderColor)webApp.setHeaderColor("#070B18");
  if(webApp.setBackgroundColor)webApp.setBackgroundColor("#070B18");
 }
}catch(_){}
})();
