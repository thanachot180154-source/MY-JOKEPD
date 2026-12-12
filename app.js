
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getDatabase,
  ref,
  set,
  get,
  onValue,
  update,
  push,
  remove
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

/* ===============================
   FIREBASE CONFIG
================================ */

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

/* ใส่ YouTube Data API Key ใหม่ของคุณ */
const YOUTUBE_API_KEY = "AIzaSyCHUtSGw6ddSmSJSaugloqgLSTrWyVnRAY";

/* ===============================
   INITIALIZE
================================ */

const $ = id => document.getElementById(id);

const params = new URLSearchParams(location.search);
const roomFromUrl = params.get("room");

let db;
let auth;
let queue = [];
let player = null;
let playerReady = false;
let currentRoom = roomFromUrl;
let roomUnsubscribe = null;
let lastLoadedVideoId = "";
let pendingVideoId = "";
let latestNowPlaying = null;
let advancing = false;

const ready =
  firebaseConfig.apiKey !== "YOUR_FIREBASE_API_KEY";

if (ready) {
  const app = initializeApp(firebaseConfig);

  db = getDatabase(app);
  auth = getAuth(app);

  $("connection").textContent = "พร้อมใช้งาน";
} else {
  $("connection").textContent = "รอตั้งค่า Firebase";
}

/* ===============================
   BASIC FUNCTIONS
================================ */

function show(id) {
  ["setup", "admin", "guest"].forEach(x => {
    $(x).classList.toggle("hidden", x !== id);
  });
}

function notify(msg) {
  $("notice").textContent = msg;
  $("notice").classList.remove("hidden");

  setTimeout(() => {
    $("notice").classList.add("hidden");
  }, 2600);
}

function makeCode() {
  return Math.random().toString(36)
    .slice(2, 8)
    .toUpperCase();
}

async function ensureUser() {
  if (!auth) {
    throw new Error("Firebase ยังไม่ได้ตั้งค่า");
  }

  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }

  return auth.currentUser;
}

function roomUrl(code) {
  return `${location.origin}${location.pathname}?room=${code}`;
}

function escapeHtml(s = "") {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

/* ===============================
   FIREBASE ROOM SYSTEM
================================ */

function listen(code) {
  if (roomUnsubscribe) {
    roomUnsubscribe();
    roomUnsubscribe = null;
  }

  const roomRef = ref(db, `rooms/${code}`);

  roomUnsubscribe = onValue(roomRef, snap => {
    const data = snap.val();

    if (!data) {
      notify("ไม่พบห้องนี้ หรือห้องถูกปิดแล้ว");
      return;
    }

    queue = Object.entries(data.queue || {})
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => a.createdAt - b.createdAt);

    renderQueue();
    renderGuestQueue();

    latestNowPlaying = data.nowPlaying || null;

    if (latestNowPlaying) {
      $("nowTitle").textContent =
        latestNowPlaying.title || "กำลังเล่น";

      const videoId = latestNowPlaying.videoId;

      if (
        playerReady &&
        videoId &&
        videoId !== lastLoadedVideoId
      ) {
        lastLoadedVideoId = videoId;

        // เตรียมเพลง ไม่สั่งเล่นอัตโนมัติ
        player.cueVideoById(videoId);
      }
    } else {
      $("nowTitle").textContent = "ยังไม่มีเพลง";
    }
  });
}

/* ===============================
   QUEUE SYSTEM
================================ */

function trackHTML(t, i, admin) {
  return `
    <div class="track">
      <img
        src="https://i.ytimg.com/vi/${encodeURIComponent(t.videoId)}/mqdefault.jpg"
        alt=""
      >

      <div class="track-info">
        <div class="track-title">
          ${escapeHtml(t.title)}
        </div>

        <div class="track-sub">
          ลำดับ ${i + 1} • ${escapeHtml(t.artist || "YouTube")}
        </div>
      </div>

      ${
        admin
          ? `<button class="secondary" data-remove="${t.id}">ลบ</button>`
          : `<span class="pill">#${i + 1}</span>`
      }
    </div>
  `;
}

function renderQueue() {
  $("queueCount").textContent = `${queue.length} เพลง`;

  $("queue").classList.toggle("empty", !queue.length);

  $("queue").innerHTML = queue.length
    ? queue.map((t, i) => trackHTML(t, i, true)).join("")
    : "ยังไม่มีเพลงในคิว";

  $("queue").querySelectorAll("[data-remove]")
    .forEach(b => {
      b.onclick = async () => {
        await remove(
          ref(db, `rooms/${currentRoom}/queue/${b.dataset.remove}`)
        );
        notify("ลบเพลงแล้ว");
      };
    });
}

function renderGuestQueue() {
  $("guestCount").textContent = `${queue.length} เพลง`;

  $("guestQueue").classList.toggle("empty", !queue.length);

  $("guestQueue").innerHTML = queue.length
    ? queue.map((t, i) => trackHTML(t, i, false)).join("")
    : "ยังไม่มีเพลงในคิว";
}

/* ===============================
   CREATE ROOM
================================ */

$("createRoom").onclick = async () => {
  try {
    if (!ready) {
      notify("ต้องตั้งค่า Firebase ก่อน");
      return;
    }

    const user = await ensureUser();

    currentRoom = makeCode();

    await set(ref(db, `rooms/${currentRoom}`), {
      ownerUid: user.uid,
      createdAt: Date.now(),
      queue: {},
      nowPlaying: null
    });

    history.replaceState({}, "", `?room=${currentRoom}`);

    await openAdmin();

  } catch (e) {
    notify("สร้างห้องไม่สำเร็จ: " + e.message);
  }
};

async function openAdmin() {
  await ensureUser();

  show("admin");

  $("roomCode").textContent = currentRoom;

  listen(currentRoom);

  const link = roomUrl(currentRoom);

  $("qr").innerHTML = `
    <img
      alt="QR Code"
      src="https://api.qrserver.com/v1/create-qr-code/?size=190x190&data=${encodeURIComponent(link)}"
    >
  `;
}

$("copyLink").onclick = async () => {
  try {
    await navigator.clipboard.writeText(roomUrl(currentRoom));
    notify("คัดลอกลิงก์แล้ว");
  } catch {
    notify("คัดลอกไม่ได้ กรุณาคัดลอกลิงก์จากแถบที่อยู่");
  }
};

$("closeRoom").onclick = async () => {
  if (confirm("ปิดห้องนี้และลบคิวเพลงทั้งหมด?")) {
    await remove(ref(db, `rooms/${currentRoom}`));

    if (roomUnsubscribe) roomUnsubscribe();

    history.replaceState({}, "", location.pathname);

    currentRoom = null;
    queue = [];
    latestNowPlaying = null;
    lastLoadedVideoId = "";

    show("setup");
  }
};

/* ===============================
   YOUTUBE SEARCH
================================ */

$("searchBtn").onclick = searchSongs;

$("searchInput").addEventListener("keydown", e => {
  if (e.key === "Enter") searchSongs();
});

async function searchSongs() {
  const q = $("searchInput").value.trim();

  if (!q) return;

  if (
    !YOUTUBE_API_KEY ||
    YOUTUBE_API_KEY === "PASTE_YOUR_NEW_YOUTUBE_API_KEY"
  ) {
    notify("กรุณาใส่ YouTube API Key ใหม่");
    return;
  }

  $("results").textContent = "กำลังค้นหา…";

  try {
    const u =
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&q=${encodeURIComponent(q)}&key=${YOUTUBE_API_KEY}`;

    const r = await fetch(u);
    const d = await r.json();

    if (!r.ok) {
      throw new Error(d.error?.message || "ค้นหาไม่สำเร็จ");
    }

    $("results").innerHTML = (d.items || []).map(v => {
      const id = v.id.videoId;
      const title = v.snippet.title;
      const artist = v.snippet.channelTitle;

      return `
        <div class="track">
          <img src="${v.snippet.thumbnails.medium.url}" alt="">

          <div class="track-info">
            <div class="track-title">${escapeHtml(title)}</div>
            <div class="track-sub">${escapeHtml(artist)}</div>
          </div>

          <button
            class="primary"
            data-add="${id}"
            data-title="${encodeURIComponent(title)}"
            data-artist="${encodeURIComponent(artist)}"
          >＋ เพิ่ม</button>
        </div>
      `;
    }).join("") || "ไม่พบเพลง";

    $("results").querySelectorAll("[data-add]")
      .forEach(b => {
        b.onclick = () => addSong(
          b.dataset.add,
          decodeURIComponent(b.dataset.title),
          decodeURIComponent(b.dataset.artist)
        );
      });

  } catch (e) {
    $("results").textContent = "ค้นหาไม่สำเร็จ: " + e.message;
  }
}

/* ===============================
   ADD SONG
================================ */

async function addSong(videoId, title, artist) {
  try {
    const user = await ensureUser();

    const snap = await get(ref(db, `rooms/${currentRoom}`));

    if (!snap.exists()) {
      notify("ห้องนี้ปิดแล้ว");
      return;
    }

    await push(
      ref(db, `rooms/${currentRoom}/queue`),
      {
        videoId,
        title,
        artist,
        createdAt: Date.now(),
        requestedBy: user.uid
      }
    );

    notify("เพิ่มเพลงเข้าคิวแล้ว");

  } catch (e) {
    notify("เพิ่มเพลงไม่สำเร็จ: " + e.message);
  }
}

/* ===============================
   PLAYER CONTROLS
================================ */

$("next").onclick = () => playNext(false);

$("prev").onclick = () => {
  if (!playerReady) return;

  player.seekTo(0, true);
};

$("toggle").onclick = () => {
  if (!playerReady) {
    notify("เครื่องเล่นยังไม่พร้อม");
    return;
  }

  // เปิดเสียงเมื่อผู้ใช้กดปุ่ม
  player.unMute();
  player.setVolume(100);

  const state = player.getPlayerState();

  if (state === YT.PlayerState.PLAYING) {
    player.pauseVideo();
  } else {
    player.playVideo();
  }
};

/* ===============================
   PLAY NEXT
================================ */

async function playNext(automatic = false) {
  if (advancing) return;

  if (!queue.length) {
    if (!automatic) notify("ไม่มีเพลงในคิว");
    return;
  }

  const t = queue[0];

  advancing = true;

  try {
    // สั่งโหลดทันทีเมื่อกดปุ่ม
    // เพื่อให้เบราว์เซอร์รับรู้การกระทำของผู้ใช้
    lastLoadedVideoId = t.videoId;

    if (playerReady) {
      if (!automatic) {
        player.unMute();
        player.setVolume(100);
      }

      player.loadVideoById({
        videoId: t.videoId,
        suggestedQuality: "large"
      });
    } else {
      pendingVideoId = t.videoId;
    }

    // อัปเดต Firebase
    await remove(
      ref(db, `rooms/${currentRoom}/queue/${t.id}`)
    );

    await update(
      ref(db, `rooms/${currentRoom}`),
      {
        nowPlaying: {
          videoId: t.videoId,
          title: t.title,
          artist: t.artist,
          playedAt: Date.now()
        }
      }
    );

    $("nowTitle").textContent = t.title;

    if (!automatic && !playerReady) {
      notify("เตรียมเพลงแล้ว กรุณากดเล่นเมื่อเครื่องเล่นพร้อม");
    } else if (!automatic) {
      notify("กำลังเล่น: " + t.title);
    }

  } catch (e) {
    lastLoadedVideoId = "";
    notify("เล่นเพลงไม่สำเร็จ: " + e.message);
  } finally {
    advancing = false;
  }
}

/* ===============================
   YOUTUBE IFRAME PLAYER
================================ */

function initYouTubePlayer() {
  if (!window.YT || !window.YT.Player || player) return;

  player = new YT.Player("player", {
    videoId: "",

    playerVars: {
      autoplay: 0,
      controls: 1,
      rel: 0,
      playsinline: 1,
      enablejsapi: 1,
      origin: location.origin
    },

    events: {
      onReady: () => {
        playerReady = true;

        player.setVolume(100);
        player.unMute();

        console.log("MY JUKEPD Player Ready");

        if (pendingVideoId) {
          const id = pendingVideoId;
          pendingVideoId = "";
          lastLoadedVideoId = id;
          player.cueVideoById(id);
        } else if (latestNowPlaying?.videoId) {
          lastLoadedVideoId = latestNowPlaying.videoId;
          player.cueVideoById(latestNowPlaying.videoId);
        }
      },

      onStateChange: e => {
        if (e.data === YT.PlayerState.ENDED) {
          playNext(true);
        }

        if (e.data === YT.PlayerState.PLAYING) {
          player.unMute();
        }
      },

      onError: e => {
        console.error("YouTube Player Error:", e.data);

        notify(
          "เพลงนี้เล่นไม่ได้ กรุณาเลือกเพลงอื่น (รหัส " + e.data + ")"
        );
      }
    }
  });
}

/* ===============================
   LOAD YOUTUBE API
================================ */

window.onYouTubeIframeAPIReady = initYouTubePlayer;

if (window.YT && window.YT.Player) {
  initYouTubePlayer();
}

/* ===============================
   OPEN ROOM FROM QR
================================ */

if (roomFromUrl) {
  if (ready) {
    ensureUser()
      .then(() => get(ref(db, `rooms/${roomFromUrl}`)))
      .then(s => {
        if (!s.exists()) {
          show("guest");
          $("guestRoom").textContent = roomFromUrl;
          notify("ไม่พบห้องนี้");
          return;
        }

        show("guest");
        $("guestRoom").textContent = roomFromUrl;

        listen(roomFromUrl);
      })
      .catch(e => {
        show("guest");
        $("guestRoom").textContent = roomFromUrl;
        notify("เชื่อมต่อไม่ได้: " + e.message);
      });

  } else {
    show("guest");
    $("guestRoom").textContent = roomFromUrl;
  }

} else {
  show("setup");
}
