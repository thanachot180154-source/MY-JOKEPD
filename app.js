import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, get, onValue, update, push, remove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

/* ใส่ค่าจาก Firebase Console ใน firebaseConfig ก่อนใช้งาน */
const firebaseConfig = {
  apiKey: "AIzaSyDJOk-HLr_Sjz9X5N3PqJc1o9n039YhMTg",
  authDomain: "my-jokepd-6b93e.firebaseapp.com",
  databaseURL: "https://my-jokepd-6b93e-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "my-jokepd-6b93e",
  storageBucket: "my-jokepd-6b93e.firebasestorage.app",
  messagingSenderId: "498023961207",
  appId: "1:498023961207:web:a4cb5eb29c6f7f62106c72",
  measurementId: "G-Y50N1T6JDE"
};
/* ใส่ YouTube Data API key ที่เปิด YouTube Data API v3 */
const YOUTUBE_API_KEY = "AIzaSyCryzmRnyfFerKh9QykQUGujjB3f_v_o2U";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const roomFromUrl = params.get("room");
let db, auth, roomRef, queue = [], player, currentIndex = 0, currentRoom = roomFromUrl;
const ready = firebaseConfig.apiKey !== "YOUR_FIREBASE_API_KEY";
if (ready) {
  const app = initializeApp(firebaseConfig); db = getDatabase(app); auth = getAuth(app);
  $("connection").textContent = "พร้อมใช้งาน";
} else {
  $("connection").textContent = "รอตั้งค่า Firebase";
}
function show(id){["setup","admin","guest"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function notify(msg){$("notice").textContent=msg;$("notice").classList.remove("hidden");setTimeout(()=>$("notice").classList.add("hidden"),2600);}
function makeCode(){return Math.random().toString(36).slice(2,8).toUpperCase();}
async function ensureUser(){
  if (!auth) throw new Error("Firebase ยังไม่ได้ตั้งค่า");
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser;
}
function roomUrl(code){return `${location.origin}${location.pathname}?room=${code}`;}
function listen(code){
  roomRef=ref(db,`rooms/${code}`);
  onValue(roomRef,snap=>{
    const data=snap.val(); if(!data){notify("ไม่พบห้องนี้ หรือห้องถูกปิดแล้ว");return;}
    queue=Object.entries(data.queue||{}).map(([id,v])=>({id,...v})).sort((a,b)=>a.createdAt-b.createdAt);
    renderQueue(); renderGuestQueue();
    if(data.nowPlaying){$("nowTitle").textContent=data.nowPlaying.title||"กำลังเล่น"; if(player&&player.loadVideoById&&player.getVideoData().video_id!==data.nowPlaying.videoId)player.loadVideoById(data.nowPlaying.videoId);}
  });
}
function renderQueue(){
  $("queueCount").textContent=`${queue.length} เพลง`;
  $("queue").classList.toggle("empty",!queue.length);
  $("queue").innerHTML=queue.length?queue.map((t,i)=>trackHTML(t,i,true)).join(""):"ยังไม่มีเพลงในคิว";
  $("queue").querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>remove(ref(db,`rooms/${currentRoom}/queue/${b.dataset.remove}`)));
}
function renderGuestQueue(){
  $("guestCount").textContent=`${queue.length} เพลง`;
  $("guestQueue").classList.toggle("empty",!queue.length);
  $("guestQueue").innerHTML=queue.length?queue.map((t,i)=>trackHTML(t,i,false)).join(""):"ยังไม่มีเพลงในคิว";
}
function trackHTML(t,i,admin){return `<div class="track"><img src="https://i.ytimg.com/vi/${encodeURIComponent(t.videoId)}/mqdefault.jpg"><div class="track-info"><div class="track-title">${escapeHtml(t.title)}</div><div class="track-sub">ลำดับ ${i+1} • ${escapeHtml(t.artist||"YouTube")}</div></div>${admin?`<button class="secondary" data-remove="${t.id}">ลบ</button>`:`<span class="pill">#${i+1}</span>`}</div>`;}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("createRoom").onclick=async()=>{
 if(!ready){notify("ต้องตั้งค่า Firebase ใน app.js ก่อน ดู README");return;}
 const user = await ensureUser(); currentRoom=makeCode(); await set(ref(db,`rooms/${currentRoom}`),{ownerUid:user.uid,createdAt:Date.now(),queue:{},nowPlaying:null});
 history.replaceState({}, "", `?room=${currentRoom}`); await openAdmin();
};
async function openAdmin(){await ensureUser();show("admin");$("roomCode").textContent=currentRoom;listen(currentRoom);const link=roomUrl(currentRoom);$("qr").innerHTML=`<img alt="QR Code" src="https://api.qrserver.com/v1/create-qr-code/?size=190x190&data=${encodeURIComponent(link)}">`;}
$("copyLink").onclick=async()=>{await navigator.clipboard.writeText(roomUrl(currentRoom));notify("คัดลอกลิงก์แล้ว");};
$("closeRoom").onclick=async()=>{if(confirm("ปิดห้องนี้และลบคิวเพลงทั้งหมด?")){await remove(ref(db,`rooms/${currentRoom}`));history.replaceState({},"",location.pathname);show("setup");}};
$("searchBtn").onclick=searchSongs;
$("searchInput").addEventListener("keydown",e=>{if(e.key==="Enter")searchSongs();});
async function searchSongs(){
 const q=$("searchInput").value.trim(); if(!q)return;
 if(YOUTUBE_API_KEY==="YOUR_YOUTUBE_API_KEY"){notify("ต้องใส่ YouTube API key ใน app.js ก่อน");return;}
 $("results").textContent="กำลังค้นหา…";
 try{
  const u=`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&q=${encodeURIComponent(q)}&key=${YOUTUBE_API_KEY}`;
  const r=await fetch(u),d=await r.json(); if(!r.ok)throw Error(d.error?.message||"ค้นหาไม่สำเร็จ");
  $("results").innerHTML=(d.items||[]).map(v=>{const id=v.id.videoId,title=v.snippet.title,artist=v.snippet.channelTitle;return `<div class="track"><img src="${v.snippet.thumbnails.medium.url}"><div class="track-info"><div class="track-title">${escapeHtml(title)}</div><div class="track-sub">${escapeHtml(artist)}</div></div><button class="primary" data-add="${id}" data-title="${encodeURIComponent(title)}" data-artist="${encodeURIComponent(artist)}">＋ เพิ่ม</button></div>`}).join("")||"ไม่พบเพลง";
  $("results").querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>addSong(b.dataset.add,decodeURIComponent(b.dataset.title),decodeURIComponent(b.dataset.artist)));
 }catch(e){$("results").textContent="ค้นหาไม่สำเร็จ: "+e.message;}
}
async function addSong(videoId,title,artist){
 const user=await ensureUser(); const snap=await get(ref(db,`rooms/${currentRoom}`));if(!snap.exists()){notify("ห้องนี้ปิดแล้ว");return;}
 await push(ref(db,`rooms/${currentRoom}/queue`),{videoId,title,artist,createdAt:Date.now(),requestedBy:user.uid});
 notify("เพิ่มเพลงเข้าคิวแล้ว");
}
$("next").onclick=playNext;
$("prev").onclick=()=>{if(player?.seekTo)player.seekTo(0,true);};
$("toggle").onclick=()=>{if(player?.getPlayerState){if(player.getPlayerState()===1)player.pauseVideo();else player.playVideo();}};
async function playNext(){
 if(!queue.length){notify("ไม่มีเพลงในคิว");return;}
 const t=queue[0];await remove(ref(db,`rooms/${currentRoom}/queue/${t.id}`));
 await update(ref(db,`rooms/${currentRoom}`),{nowPlaying:{videoId:t.videoId,title:t.title,artist:t.artist}});
 if(player?.loadVideoById)player.loadVideoById(t.videoId);
}
window.onYouTubeIframeAPIReady=()=>{player=new YT.Player("player",{videoId:"",playerVars:{autoplay:0,controls:1,rel:0},events:{onStateChange:e=>{if(e.data===YT.PlayerState.ENDED)playNext();}}});};

// ตรวจสอบและสร้าง YouTube Player หาก API โหลดเสร็จแล้ว
if (window.YT && window.YT.Player && !player) {
    window.onYouTubeIframeAPIReady();
}
if(roomFromUrl){
 if(ready){ensureUser().then(()=>get(ref(db,`rooms/${roomFromUrl}`))).then(s=>{if(!s.exists()){show("guest");$("guestRoom").textContent=roomFromUrl;notify("ไม่พบห้องนี้");return;}show("guest");$("guestRoom").textContent=roomFromUrl;listen(roomFromUrl);}).catch(e=>{show("guest");$("guestRoom").textContent=roomFromUrl;notify("เชื่อมต่อไม่ได้: "+e.message);});}
 else {show("guest");$("guestRoom").textContent=roomFromUrl;}
}else show("setup");
