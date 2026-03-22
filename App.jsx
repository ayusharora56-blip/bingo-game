import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabase";

/* ═══════════════════════════════════════════════════════
   CONSTANTS & PURE HELPERS
═══════════════════════════════════════════════════════ */
const MAX_PLAYERS = 5;
const BINGO = ["B", "I", "N", "G", "O"];

function genId(len = 8) {
  return Math.random().toString(36).substr(2, len).toUpperCase();
}
function shuffleGrid() {
  const n = Array.from({ length: 25 }, (_, i) => i + 1);
  for (let i = 24; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [n[i], n[j]] = [n[j], n[i]];
  }
  return [n.slice(0, 5), n.slice(5, 10), n.slice(10, 15), n.slice(15, 20), n.slice(20, 25)];
}
function emptyGrid()   { return Array.from({ length: 5 }, () => Array(5).fill(0)); }
function emptyMarked() { return Array.from({ length: 5 }, () => Array(5).fill(false)); }

function getLines(marked) {
  const lines = [];
  for (let r = 0; r < 5; r++) if (marked[r].every(Boolean)) lines.push(`r${r}`);
  for (let c = 0; c < 5; c++) if (marked.every(row => row[c])) lines.push(`c${c}`);
  if ([0, 1, 2, 3, 4].every(i => marked[i][i]))     lines.push("d0");
  if ([0, 1, 2, 3, 4].every(i => marked[i][4 - i])) lines.push("d1");
  return lines;
}
function cellInLine(r, c, line) {
  if (line === `r${r}`)          return true;
  if (line === `c${c}`)          return true;
  if (line === "d0" && r === c)  return true;
  if (line === "d1" && r === 4 - c) return true;
  return false;
}

/* ═══════════════════════════════════════════════════════
   SUPABASE HELPERS
═══════════════════════════════════════════════════════ */
async function dbGetRoom(roomId) {
  const { data, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("id", roomId)
    .single();
  if (error) return null;
  return data;
}

async function dbGetPlayers(roomId) {
  const { data, error } = await supabase
    .from("players")
    .select("*")
    .eq("room_id", roomId)
    .order("created_at");
  if (error) return [];
  return data;
}

async function dbCreateRoom(roomId, hostId) {
  const { error } = await supabase.from("rooms").insert({
    id: roomId,
    host_id: hostId,
    status: "waiting",
    called_numbers: [],
    current_player_index: 0,
    winner_id: null,
  });
  return !error;
}

async function dbUpsertPlayer(player) {
  const { error } = await supabase.from("players").upsert(player);
  return !error;
}

async function dbUpdateRoom(roomId, patch) {
  const { error } = await supabase.from("rooms").update(patch).eq("id", roomId);
  return !error;
}

async function dbUpdatePlayer(playerId, patch) {
  const { error } = await supabase.from("players").update(patch).eq("id", playerId);
  return !error;
}

/* ═══════════════════════════════════════════════════════
   STYLES
═══════════════════════════════════════════════════════ */
const STYLE = `
@import url('https://fonts.googleapis.com/css2?family=Boogaloo&family=Space+Mono:wght@700&family=Nunito:wght@700;800;900&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
body,#root{min-height:100vh;}
.ba{
  min-height:100vh;
  background:#F2EDE4;
  background-image:radial-gradient(circle at 1px 1px,rgba(0,0,0,0.06) 1px,transparent 0);
  background-size:22px 22px;
  font-family:'Nunito',sans-serif;
  display:flex;flex-direction:column;align-items:center;
  padding:20px 14px 60px;
  position:relative;overflow-x:hidden;
}
.logo-wrap{display:flex;gap:8px;margin-bottom:6px;}
.logo-tile{
  width:78px;height:78px;background:#4A7CF7;border-radius:16px;
  border:3px solid #111;box-shadow:4px 4px 0 #111;
  display:flex;align-items:center;justify-content:center;
  font-family:'Boogaloo',cursive;font-size:50px;color:#fff;
  line-height:1;user-select:none;transition:transform .15s;
}
.logo-tile:hover{transform:translateY(-3px);}
.logo-sub{font-family:'Space Mono',monospace;font-size:13px;color:#888;letter-spacing:2px;text-align:center;margin-bottom:30px;}
.card{background:#fff;border:3px solid #111;border-radius:20px;box-shadow:5px 5px 0 #111;padding:28px 30px;width:100%;max-width:480px;}
.inp{width:100%;padding:13px 16px;border:3px solid #111;border-radius:12px;font-family:'Nunito',sans-serif;font-size:16px;font-weight:700;background:#F9F7F3;outline:none;margin-bottom:14px;transition:border-color .2s,box-shadow .2s;}
.inp:focus{border-color:#4A7CF7;box-shadow:3px 3px 0 #4A7CF7;}
.inp::placeholder{color:#bbb;font-weight:600;}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;padding:13px 18px;border:3px solid #111;border-radius:12px;font-family:'Nunito',sans-serif;font-size:14px;font-weight:900;letter-spacing:1px;cursor:pointer;transition:all .1s;text-transform:uppercase;user-select:none;}
.btn:disabled{opacity:.5;cursor:not-allowed;}
.btn:not(:disabled):active{transform:translate(2px,2px)!important;box-shadow:1px 1px 0 #111!important;}
.btn-blue{background:#4A7CF7;color:#fff;box-shadow:4px 4px 0 #111;width:100%;}
.btn-blue:not(:disabled):hover{box-shadow:6px 6px 0 #111;transform:translate(-1px,-1px);}
.btn-yellow{background:#FFD93D;color:#111;box-shadow:3px 3px 0 #111;}
.btn-yellow:not(:disabled):hover{box-shadow:5px 5px 0 #111;transform:translate(-1px,-1px);}
.btn-pink{background:#FF3D8B;color:#fff;box-shadow:3px 3px 0 #111;}
.btn-pink:not(:disabled):hover{box-shadow:5px 5px 0 #111;transform:translate(-1px,-1px);}
.btn-green{background:#2ECC71;color:#fff;box-shadow:4px 4px 0 #111;width:100%;}
.btn-green:not(:disabled):hover{box-shadow:6px 6px 0 #111;transform:translate(-1px,-1px);}
.btn-ghost{background:#fff;color:#111;box-shadow:3px 3px 0 #111;}
.btn-ghost:not(:disabled):hover{box-shadow:5px 5px 0 #111;transform:translate(-1px,-1px);}
.btn-sm{padding:8px 14px;font-size:12px;}
.tracker{display:flex;gap:6px;margin:8px 0 12px;justify-content:center;}
.t-tile{width:50px;height:50px;border-radius:10px;border:2.5px solid #ccc;background:#e5e5e5;display:flex;align-items:center;justify-content:center;font-family:'Boogaloo',cursive;font-size:30px;color:#bbb;box-shadow:2px 2px 0 #ccc;transition:all .35s cubic-bezier(.175,.885,.32,1.275);}
.t-tile.lit{background:#2ECC71;border-color:#111;color:#fff;box-shadow:3px 3px 0 #111;transform:scale(1.1) rotate(-2deg);}
.grid-wrap{background:#fff;border:3px solid #111;border-radius:16px;box-shadow:5px 5px 0 #111;padding:10px;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;width:100%;max-width:370px;}
.gc{aspect-ratio:1;border:2.5px solid #d0d0d0;border-radius:10px;display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:17px;font-weight:700;background:#fafafa;cursor:pointer;position:relative;overflow:hidden;transition:all .15s;user-select:none;}
.gc:hover:not(.gm):not(.ge){border-color:#4A7CF7;background:#EEF3FF;transform:scale(1.04);}
.gc.gm{background:#FF3D8B;border-color:#FF3D8B;color:#fff;}
.gc.gm.gw{background:#7B003A;border-color:#7B003A;}
.gc.ge{cursor:default;}
.gc input{width:100%;height:100%;border:none;background:transparent;text-align:center;font-family:'Space Mono',monospace;font-size:17px;font-weight:700;color:#111;outline:none;}
.xm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;}
.xm::before,.xm::after{content:'';position:absolute;width:68%;height:3px;background:rgba(255,255,255,.8);border-radius:2px;}
.xm::before{transform:rotate(45deg);}
.xm::after{transform:rotate(-45deg);}
.cn-lbl{position:relative;z-index:1;font-size:15px;}
.mode-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;width:100%;max-width:700px;}
.mc{background:#fff;border:3px solid #111;border-radius:18px;box-shadow:5px 5px 0 #111;padding:26px 18px 22px;display:flex;flex-direction:column;align-items:center;gap:12px;cursor:pointer;transition:all .15s;user-select:none;}
.mc:hover{transform:translate(-3px,-3px);box-shadow:8px 8px 0 #111;}
.mc:active{transform:translate(1px,1px);box-shadow:2px 2px 0 #111;}
.mi{width:66px;height:66px;border-radius:15px;display:flex;align-items:center;justify-content:center;font-size:30px;}
.mi.b{background:#4A7CF7;} .mi.y{background:#FFD93D;} .mi.p{background:#FF3D8B;}
.toast{position:fixed;top:16px;left:50%;transform:translateX(-50%) translateY(-90px);background:#111;color:#fff;padding:11px 22px;border-radius:50px;font-family:'Nunito',sans-serif;font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px;z-index:9999;box-shadow:0 6px 24px rgba(0,0,0,.25);transition:transform .35s cubic-bezier(.175,.885,.32,1.275);white-space:nowrap;}
.toast.show{transform:translateX(-50%) translateY(0);}
.overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:1000;backdrop-filter:blur(5px);}
.wm{background:#fff;border:4px solid #111;border-radius:24px;box-shadow:8px 8px 0 #111;padding:40px 50px;text-align:center;animation:pop-in .4s cubic-bezier(.175,.885,.32,1.275);}
@keyframes pop-in{from{transform:scale(.5) rotate(-6deg);opacity:0;}to{transform:scale(1) rotate(0);opacity:1;}}
.cf{position:fixed;pointer-events:none;z-index:2000;animation:cf-fall linear forwards;}
@keyframes cf-fall{0%{transform:translateY(-20px) rotate(0);opacity:1;}100%{transform:translateY(100vh) rotate(720deg);opacity:0;}}
.room-id-box{display:flex;align-items:center;gap:10px;background:#F9F7F3;border:2.5px solid #111;border-radius:10px;padding:10px 16px;margin:12px 0;}
.your-turn{background:#FFD93D;border:2.5px solid #111;border-radius:50px;padding:6px 16px;font-size:12px;font-weight:900;letter-spacing:1px;box-shadow:3px 3px 0 #111;text-transform:uppercase;animation:pulse 1s ease-in-out infinite;}
@keyframes pulse{0%,100%{transform:scale(1);}50%{transform:scale(1.06);}}
.wait-turn{background:#e8e8e8;border:2px solid #ccc;border-radius:50px;padding:6px 16px;font-size:12px;font-weight:700;color:#888;text-transform:uppercase;}
.p-bingo{display:flex;gap:3px;}
.pb{width:19px;height:19px;border-radius:4px;background:#ddd;display:flex;align-items:center;justify-content:center;font-family:'Boogaloo',cursive;font-size:12px;color:#aaa;}
.pb.lit{background:#2ECC71;color:#fff;}
.called-panel{background:#F9F7F3;border:2px solid #ddd;border-radius:12px;padding:10px;margin-top:10px;max-width:370px;width:100%;}
.cn-list{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;}
.cn-chip{width:30px;height:30px;border-radius:6px;background:#e0e0e0;display:flex;align-items:center;justify-content:center;font-family:'Space Mono',monospace;font-size:11px;font-weight:700;color:#888;}
.cn-chip.cur{background:#FF3D8B;color:#fff;}
.others-panel{width:100%;max-width:370px;background:#fff;border:2px solid #ddd;border-radius:14px;padding:12px;margin-top:8px;}
.pi{display:flex;align-items:center;gap:9px;padding:7px 0;border-bottom:2px dashed #f0f0f0;}
.pi:last-child{border-bottom:none;}
.pd{width:9px;height:9px;border-radius:50%;flex-shrink:0;}
.topbar{display:flex;align-items:center;justify-content:space-between;width:100%;max-width:430px;margin-bottom:12px;}
.game-header{width:100%;max-width:400px;display:flex;flex-direction:column;align-items:center;}
.wb{background:#fff;border:2.5px solid #111;border-radius:50px;padding:9px 22px;font-size:14px;font-weight:800;box-shadow:3px 3px 0 #111;display:flex;align-items:center;gap:8px;margin-bottom:24px;}
.ct{font-family:'Boogaloo',cursive;font-size:46px;color:#111;letter-spacing:2px;margin-bottom:4px;text-align:center;}
.csub{font-size:14px;color:#888;font-weight:700;margin-bottom:26px;text-align:center;}
.setup-hint{font-size:12px;color:#aaa;font-weight:700;text-align:center;margin-top:8px;letter-spacing:.5px;}
@media(max-width:580px){
  .logo-tile{width:54px;height:54px;font-size:35px;}
  .mode-grid{grid-template-columns:1fr;}
  .mc{flex-direction:row;padding:16px;}
  .mi{width:52px;height:52px;flex-shrink:0;}
  .ct{font-size:32px;}
  .gc{font-size:14px;} .gc input{font-size:14px;}
  .t-tile{width:42px;height:42px;font-size:24px;}
  .wm{padding:30px 24px;}
}
`;

/* ═══════════════════════════════════════════════════════
   CONFETTI
═══════════════════════════════════════════════════════ */
const CC = ["#FF3D8B","#4A7CF7","#FFD93D","#2ECC71","#FF6B35","#A855F7","#FF9F43"];
function Confetti({ active }) {
  const [pieces, setPieces] = useState([]);
  useEffect(() => {
    if (!active) { setPieces([]); return; }
    setPieces(Array.from({ length: 90 }, (_, i) => ({
      id: i, x: Math.random() * 100, delay: Math.random() * 1.8,
      dur: 2.2 + Math.random() * 2, color: CC[i % CC.length],
      size: 7 + Math.random() * 8, shape: Math.random() > .5 ? '50%' : '3px',
    })));
    const t = setTimeout(() => setPieces([]), 6000);
    return () => clearTimeout(t);
  }, [active]);
  return <>{pieces.map(p => (
    <div key={p.id} className="cf" style={{
      left: `${p.x}vw`, top: 0, width: p.size, height: p.size,
      background: p.color, borderRadius: p.shape,
      animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`,
    }}/>
  ))}</>;
}

function Toast({ msg, show }) {
  return <div className={`toast ${show ? 'show' : ''}`}><span>✦</span>{msg}</div>;
}

function BingoLogo() {
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="logo-wrap">
        {BINGO.map(l => <div key={l} className="logo-tile">{l}</div>)}
      </div>
      <div className="logo-sub">Neo-Pop Arcade Edition</div>
    </div>
  );
}

function Tracker({ count }) {
  return (
    <div className="tracker">
      {BINGO.map((l, i) => <div key={l} className={`t-tile ${i < count ? 'lit' : ''}`}>{l}</div>)}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   WELCOME
═══════════════════════════════════════════════════════ */
function WelcomeScreen({ onEnter }) {
  const [name, setName] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', paddingTop: 36 }}>
      <BingoLogo />
      <div className="card">
        <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 2, color: '#999', marginBottom: 10, textTransform: 'uppercase' }}>
          Enter Your Name
        </div>
        <input className="inp" placeholder="Your name here..." value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && name.trim() && onEnter(name.trim())}
          autoFocus />
        <button className="btn btn-blue" onClick={() => name.trim() && onEnter(name.trim())}>
          🎮 Let's Play!
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   MODE SELECT
═══════════════════════════════════════════════════════ */
function ModeScreen({ playerName, onSingle, onCreate, onJoin }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', paddingTop: 16 }}>
      <div className="wb"><span>✦</span>Welcome {playerName}!</div>
      <div className="ct">CHOOSE GAME MODE</div>
      <div className="csub">Pick how you'd like to play</div>
      <div className="mode-grid">
        <div className="mc" onClick={onSingle}>
          <div className="mi b">👤</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: 1, textTransform: 'uppercase' }}>Single Player</div>
            <div style={{ fontSize: 13, color: '#888', fontWeight: 700 }}>Play solo</div>
          </div>
        </div>
        <div className="mc" onClick={onCreate}>
          <div className="mi y">➕</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: 1, textTransform: 'uppercase' }}>Create Room</div>
            <div style={{ fontSize: 13, color: '#888', fontWeight: 700 }}>Host a game</div>
          </div>
        </div>
        <div className="mc" onClick={onJoin}>
          <div className="mi p">👥</div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, letterSpacing: 1, textTransform: 'uppercase' }}>Join Room</div>
            <div style={{ fontSize: 13, color: '#888', fontWeight: 700 }}>Join friends</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   JOIN ROOM
═══════════════════════════════════════════════════════ */
function JoinScreen({ playerName, onJoin, onBack, showToast }) {
  const [rid, setRid] = useState('');
  const [busy, setBusy] = useState(false);

  const go = async () => {
    const id = rid.trim().toUpperCase();
    if (!id) return;
    setBusy(true);
    const room = await dbGetRoom(id);
    if (!room)                         { showToast("Room not found!");     setBusy(false); return; }
    if (room.status !== 'waiting')     { showToast("Game already started!"); setBusy(false); return; }
    const players = await dbGetPlayers(id);
    if (players.length >= MAX_PLAYERS) { showToast("Room is full!");       setBusy(false); return; }
    await onJoin(id);
    setBusy(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', paddingTop: 36 }}>
      <div className="ct" style={{ marginBottom: 16 }}>JOIN A ROOM</div>
      <div style={{ fontSize: 14, color: '#888', fontWeight: 700, marginBottom: 18 }}>Welcome, {playerName}!</div>
      <div className="card">
        <div style={{ fontSize: 15, fontWeight: 900, letterSpacing: 2, textAlign: 'center', marginBottom: 14, textTransform: 'uppercase' }}>
          Enter Room ID
        </div>
        <input className="inp" placeholder="ROOM ID" value={rid}
          onChange={e => setRid(e.target.value.toUpperCase())}
          onKeyDown={e => e.key === 'Enter' && go()}
          maxLength={8}
          style={{ textAlign: 'center', letterSpacing: 5, fontSize: 22 }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button className="btn btn-ghost" onClick={onBack}>← Back</button>
          <button className="btn btn-pink" onClick={go} disabled={busy}>{busy ? '...' : 'JOIN'}</button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   WAITING ROOM
═══════════════════════════════════════════════════════ */
function WaitingRoom({ roomId, playerId, isHost, onStart, onBack, showToast }) {
  const [players, setPlayers] = useState([]);
  const [room, setRoom]       = useState(null);

  useEffect(() => {
    // Initial load
    (async () => {
      const [r, ps] = await Promise.all([dbGetRoom(roomId), dbGetPlayers(roomId)]);
      if (r) setRoom(r);
      if (ps) setPlayers(ps);
      if (r?.status === 'setup' || r?.status === 'playing') onStart(r, ps);
    })();

    // Subscribe to room changes (status)
    const roomSub = supabase
      .channel(`waiting-room-${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        payload => {
          const r = payload.new;
          setRoom(r);
          if (r.status === 'setup' || r.status === 'playing') {
            dbGetPlayers(roomId).then(ps => onStart(r, ps));
          }
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` },
        async () => {
          const ps = await dbGetPlayers(roomId);
          setPlayers(ps);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(roomSub); };
  }, [roomId]);

  const copy = () => {
    navigator.clipboard?.writeText(roomId).catch(() => {});
    showToast(`Copied: ${roomId}`);
  };

  const startGame = async () => {
    if (players.length < 1) { showToast("Need at least 1 player!"); return; }
    await dbUpdateRoom(roomId, { status: 'setup' });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', paddingTop: 30 }}>
      <div style={{ width: '100%', maxWidth: 430, marginBottom: 16 }}>
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← Back</button>
      </div>
      <div className="card" style={{ maxWidth: 420 }}>
        <div style={{ fontSize: 20, fontWeight: 900, letterSpacing: 2, textAlign: 'center', marginBottom: 14, textTransform: 'uppercase' }}>
          ⏳ Waiting Room
        </div>
        <div className="room-id-box">
          <div>
            <div style={{ fontFamily: "'Space Mono',monospace", fontSize: 10, color: '#aaa', letterSpacing: 1 }}>ROOM ID</div>
            <div style={{ fontFamily: "'Space Mono',monospace", fontSize: 22, fontWeight: 700 }}>{roomId}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={copy} style={{ marginLeft: 'auto' }}>📋 Copy</button>
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, color: '#888', margin: '12px 0 6px', textTransform: 'uppercase', letterSpacing: 1 }}>
          Players ({players.length}/{MAX_PLAYERS})
        </div>
        {players.map(p => (
          <div key={p.id} className="pi">
            <div className="pd" style={{ background: p.id === playerId ? '#4A7CF7' : '#2ECC71' }} />
            <span style={{ fontWeight: 800, fontSize: 14 }}>{p.name}{p.id === playerId ? ' (you)' : ''}</span>
          </div>
        ))}
        {players.length === 0 && (
          <div style={{ color: '#ccc', fontWeight: 700, fontSize: 13, padding: '6px 0' }}>No players yet...</div>
        )}
        {isHost ? (
          <button className="btn btn-green" style={{ marginTop: 18 }} onClick={startGame}>▶ Start Game</button>
        ) : (
          <div style={{ textAlign: 'center', color: '#999', fontWeight: 700, fontSize: 13, marginTop: 14 }}>
            Waiting for host to start...
          </div>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   WIN MODAL
═══════════════════════════════════════════════════════ */
function WinModal({ isMe, winnerName, onPlayAgain }) {
  return (
    <div className="overlay">
      <div className="wm">
        <div style={{ fontSize: 54, marginBottom: 10 }}>🏆</div>
        <div style={{ fontFamily: "'Boogaloo',cursive", fontSize: 52, color: '#111', marginBottom: 4 }}>BINGO!</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#666', marginBottom: 24 }}>
          {isMe ? 'You Win! 🎉' : `${winnerName} Wins!`}
        </div>
        <button className="btn btn-blue" style={{ width: 'auto', padding: '12px 36px' }} onClick={onPlayAgain}>
          🔄 Play Again
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   GAME SCREEN
═══════════════════════════════════════════════════════ */
function GameScreen({ playerName, playerId, roomId, isMultiplayer, initialPlayers, onLeave, showToast }) {
  const [grid,    setGrid]    = useState(() => emptyGrid());
  const [marked,  setMarked]  = useState(() => emptyMarked());
  const [locked,  setLocked]  = useState(false);
  const [lines,   setLines]   = useState([]);
  const [bingoCount, setBingoCount] = useState(0);
  const [won,     setWon]     = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [confetti,setConfetti]= useState(false);
  const [players, setPlayers] = useState(initialPlayers || []);
  const [room,    setRoom]    = useState(null);
  const [isMyTurn,setIsMyTurn]= useState(false);
  const [winnerName,setWinnerName] = useState('');
  const [calledNums,setCalledNums] = useState([]);

  // Refs for stale-closure-free access
  const gridRef      = useRef(grid);
  const markedRef    = useRef(marked);
  const wonRef       = useRef(won);
  const lockedRef    = useRef(locked);
  const calledLenRef = useRef(0);

  useEffect(() => { gridRef.current   = grid;   }, [grid]);
  useEffect(() => { markedRef.current = marked; }, [marked]);
  useEffect(() => { wonRef.current    = won;    }, [won]);
  useEffect(() => { lockedRef.current = locked; }, [locked]);

  // Apply a list of numbers to the current grid → returns new bingo count
  const applyNumbers = useCallback((nums) => {
    const g = gridRef.current;
    const m = markedRef.current.map(r => [...r]);
    for (const num of nums) {
      for (let r = 0; r < 5; r++)
        for (let c = 0; c < 5; c++)
          if (g[r][c] === num) m[r][c] = true;
    }
    const newLines = getLines(m);
    setMarked(m); markedRef.current = m;
    setLines(newLines);
    const cnt = newLines.length;
    setBingoCount(cnt);
    return cnt;
  }, []);

  // Validate grid
  const isGridValid = useCallback(() => {
    const flat = grid.flat();
    if (flat.some(n => !n || n < 1 || n > 25)) return false;
    return new Set(flat).size === 25;
  }, [grid]);

  // Auto fill
  const autoFill = () => { setGrid(shuffleGrid()); showToast("Grid generated!"); };

  // Lock grid
  const lockGrid = async () => {
    if (!isGridValid()) { showToast("Fill all 25 cells with unique numbers 1–25!"); return; }
    setLocked(true); lockedRef.current = true;
    showToast("Grid locked! Let's play!");

    if (isMultiplayer) {
      // Save grid + mark ready; if all ready → start playing
      await dbUpdatePlayer(playerId, { grid: gridRef.current, marked: emptyMarked(), ready: true });
      const allPlayers = await dbGetPlayers(roomId);
      const allReady = allPlayers.every(p => p.ready);
      if (allReady) await dbUpdateRoom(roomId, { status: 'playing' });
    }
  };

  // Single-player: mark clicked cell
  const markCell = (r, c) => {
    if (!lockedRef.current || markedRef.current[r][c] || wonRef.current) return;
    const cnt = applyNumbers([gridRef.current[r][c]]);
    if (cnt >= 5) {
      wonRef.current = true; setWon(true);
      setTimeout(() => { setShowWin(true); setConfetti(true); showToast("🎉 BINGO! You win!"); }, 300);
    }
  };

  // Multiplayer: call a number by clicking your cell
  const callNumber = async (r, c) => {
    if (!lockedRef.current || !isMyTurn || markedRef.current[r][c] || wonRef.current) return;
    const num = gridRef.current[r][c];
    if (!num) return;

    // Re-fetch room to get latest state (avoid race conditions)
    const latest = await dbGetRoom(roomId);
    if (!latest) return;
    if ((latest.called_numbers || []).includes(num)) { showToast("Already called!"); return; }

    const newCalled   = [...(latest.called_numbers || []), num];
    const allPlayers  = await dbGetPlayers(roomId);
    const nextIdx     = (latest.current_player_index + 1) % allPlayers.length;

    // Mark locally
    const cnt = applyNumbers([num]);
    calledLenRef.current = newCalled.length;

    // Persist our marked state
    await dbUpdatePlayer(playerId, { marked: markedRef.current, bingo_count: cnt });

    // Update room (called numbers + whose turn it is + optional winner)
    const patch = { called_numbers: newCalled, current_player_index: nextIdx };
    if (cnt >= 5 && !wonRef.current) patch.winner_id = playerId;
    await dbUpdateRoom(roomId, patch);

    setCalledNums(newCalled);

    if (cnt >= 5 && !wonRef.current) {
      wonRef.current = true; setWon(true);
      setTimeout(() => { setShowWin(true); setConfetti(true); showToast("🎉 BINGO! You win!"); }, 300);
    }
  };

  // Multiplayer real-time subscription
  useEffect(() => {
    if (!isMultiplayer) return;

    const channel = supabase
      .channel(`game-${roomId}-${playerId}`)
      // Room changes → new numbers called, turn changes, winner
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        payload => {
          const r = payload.new;
          setRoom(r);

          // Whose turn is it?
          setPlayers(prev => {
            const myIdx = prev.findIndex(p => p.id === playerId);
            setIsMyTurn(r.status === 'playing' && r.current_player_index === myIdx);
            return prev;
          });

          // Apply any new called numbers to our grid
          const called = r.called_numbers || [];
          setCalledNums(called);
          if (called.length > calledLenRef.current && lockedRef.current) {
            const newNums = called.slice(calledLenRef.current);
            calledLenRef.current = called.length;
            const cnt = applyNumbers(newNums);
            // Persist our updated marked state
            dbUpdatePlayer(playerId, { marked: markedRef.current, bingo_count: cnt });
          }

          // Winner
          if (r.winner_id && !wonRef.current) {
            setPlayers(prev => {
              const winner = prev.find(p => p.id === r.winner_id);
              if (winner) {
                setWinnerName(winner.name);
                wonRef.current = true; setWon(true);
                const isMe = r.winner_id === playerId;
                setTimeout(() => {
                  setShowWin(true);
                  if (isMe) { setConfetti(true); showToast("🎉 BINGO! You win!"); }
                  else showToast(`🎊 ${winner.name} wins!`);
                }, 300);
              }
              return prev;
            });
          }
        }
      )
      // Player changes → bingo counts, ready status
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` },
        async () => {
          const ps = await dbGetPlayers(roomId);
          setPlayers(ps);
          // Check if all ready → room should be playing now
          if (ps.every(p => p.ready)) {
            const r = await dbGetRoom(roomId);
            if (r) setRoom(r);
          }
        }
      )
      .subscribe();

    // Initial room fetch
    (async () => {
      const r = await dbGetRoom(roomId);
      if (r) {
        setRoom(r);
        setCalledNums(r.called_numbers || []);
        calledLenRef.current = (r.called_numbers || []).length;
        const ps = await dbGetPlayers(roomId);
        setPlayers(ps);
        const myIdx = ps.findIndex(p => p.id === playerId);
        setIsMyTurn(r.status === 'playing' && r.current_player_index === myIdx);
      }
    })();

    return () => { supabase.removeChannel(channel); };
  }, [isMultiplayer, roomId, playerId]);

  const handleCell = (r, c) => {
    if (!locked) return;
    if (isMultiplayer) callNumber(r, c);
    else markCell(r, c);
  };

  const updateCell = (r, c, v) => {
    if (locked) return;
    const g = grid.map(row => [...row]);
    g[r][c] = v;
    setGrid(g);
  };

  const reset = () => {
    const g = emptyGrid(); const m = emptyMarked();
    setGrid(g); gridRef.current = g;
    setMarked(m); markedRef.current = m;
    setLocked(false); lockedRef.current = false;
    setLines([]); setBingoCount(0);
    setWon(false); wonRef.current = false;
    setShowWin(false); setConfetti(false);
    setCalledNums([]); calledLenRef.current = 0;
    setWinnerName('');
  };

  const myPlayer  = players.find(p => p.id === playerId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', paddingTop: 6 }}>
      <Confetti active={confetti} />

      <div className="topbar">
        <button className="btn btn-ghost btn-sm" onClick={onLeave}>← Leave Game</button>
        {isMultiplayer && locked && (
          isMyTurn
            ? <div className="your-turn">YOUR TURN — Click to call!</div>
            : <div className="wait-turn">Waiting...</div>
        )}
      </div>

      <div className="game-header">
        <Tracker count={bingoCount} />

        {/* Other players' progress */}
        {isMultiplayer && players.length > 0 && (
          <div className="others-panel">
            <div style={{ fontSize: 11, fontWeight: 900, color: '#aaa', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 }}>
              Players
            </div>
            {players.map((p, idx) => (
              <div key={p.id} className="pi">
                <div className="pd" style={{ background: p.id === playerId ? '#4A7CF7' : '#2ECC71' }} />
                <span style={{ fontWeight: 800, fontSize: 13 }}>
                  {p.name}{p.id === playerId ? ' ★' : ''}
                  {room && room.current_player_index === idx && room.status === 'playing'
                    ? <span style={{ marginLeft: 6, fontSize: 10, color: '#FFD93D', fontWeight: 900 }}>▶</span>
                    : null}
                </span>
                <div className="p-bingo">
                  {BINGO.map((l, i) => (
                    <div key={l} className={`pb ${i < (p.bingo_count || 0) ? 'lit' : ''}`}>{l}</div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Grid */}
      <div className="grid-wrap" style={{ marginTop: 8 }}>
        {grid.map((row, r) => row.map((num, c) => {
          const inLine  = lines.some(ln => cellInLine(r, c, ln));
          const isMarked = marked[r][c];
          return (
            <div
              key={`${r}-${c}`}
              className={`gc ${isMarked ? 'gm' : ''} ${isMarked && inLine ? 'gw' : ''} ${locked && !num ? 'ge' : ''}`}
              onClick={() => handleCell(r, c)}
              style={{ cursor: locked && num ? 'pointer' : locked ? 'default' : 'default' }}
            >
              {!locked ? (
                <input type="text" inputMode="numeric" value={num || ''}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, '');
                    const n = parseInt(v, 10);
                    updateCell(r, c, v === '' ? 0 : (n >= 1 && n <= 25 ? n : num || 0));
                  }}
                  maxLength={2} placeholder="" />
              ) : (
                <>
                  {isMarked && <div className="xm" />}
                  <span className="cn-lbl" style={{ opacity: isMarked ? .65 : 1 }}>{num || ''}</span>
                </>
              )}
            </div>
          );
        }))}
      </div>

      {/* Setup buttons */}
      {!locked && (
        <>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, maxWidth: 370, width: '100%' }}>
            <button className="btn btn-yellow" onClick={autoFill}>🔀 AUTO-FILL</button>
            <button className="btn btn-ghost"  onClick={lockGrid}>🔒 LOCK GRID</button>
          </div>
          {isMultiplayer && (
            <div className="setup-hint">Fill your grid, then lock it. Game starts when all players are ready.</div>
          )}
        </>
      )}

      {/* Reset (single player) */}
      {locked && !isMultiplayer && (
        <div style={{ marginTop: 10 }}>
          <button className="btn btn-ghost btn-sm" onClick={reset}>🔄 RESET</button>
        </div>
      )}

      {/* Called numbers panel */}
      {isMultiplayer && calledNums.length > 0 && (
        <div className="called-panel">
          <div style={{ fontSize: 11, fontWeight: 900, color: '#aaa', letterSpacing: 1, textTransform: 'uppercase' }}>
            Called Numbers
          </div>
          <div className="cn-list">
            {calledNums.map((n, i) => (
              <div key={`${n}-${i}`} className={`cn-chip ${i === calledNums.length - 1 ? 'cur' : ''}`}>{n}</div>
            ))}
          </div>
        </div>
      )}

      {showWin && (
        <WinModal
          isMe={!winnerName || winnerName === playerName}
          winnerName={winnerName || playerName}
          onPlayAgain={() => { setShowWin(false); reset(); }}
        />
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════
   APP ROOT
═══════════════════════════════════════════════════════ */
export default function App() {
  const [screen,     setScreen]     = useState('welcome');
  const [playerName, setPlayerName] = useState('');
  const [playerId]                  = useState(() => genId(8));
  const [roomId,     setRoomId]     = useState('');
  const [isHost,     setIsHost]     = useState(false);
  const [isMulti,    setIsMulti]    = useState(false);
  const [initPlayers,setInitPlayers]= useState([]);
  const [toast,      setToast]      = useState({ msg: '', show: false });
  const tRef = useRef(null);

  const showToast = useCallback((msg) => {
    clearTimeout(tRef.current);
    setToast({ msg, show: true });
    tRef.current = setTimeout(() => setToast(t => ({ ...t, show: false })), 2600);
  }, []);

  const enterName = (name) => { setPlayerName(name); showToast(`Welcome ${name}!`); setScreen('mode'); };
  const goSingle  = ()     => { setIsMulti(false); setScreen('game'); };

  const createRoom = async () => {
    const rid = genId(6);
    const ok  = await dbCreateRoom(rid, playerId);
    if (!ok) { showToast("Failed to create room. Check your connection."); return; }
    await dbUpsertPlayer({ id: playerId, room_id: rid, name: playerName, bingo_count: 0, ready: false });
    setRoomId(rid); setIsHost(true); setIsMulti(true);
    setScreen('waiting');
    showToast(`Room ${rid} created!`);
  };

  const joinRoom = async (rid) => {
    await dbUpsertPlayer({ id: playerId, room_id: rid, name: playerName, bingo_count: 0, ready: false });
    setRoomId(rid); setIsHost(false); setIsMulti(true);
    setScreen('waiting');
    showToast(`Joined room ${rid}!`);
  };

  const startGame = (r, ps) => {
    setInitPlayers(ps || []);
    setScreen('game');
  };

  const leave = () => {
    setScreen('mode'); setRoomId(''); setIsHost(false);
    setIsMulti(false); setInitPlayers([]);
  };

  return (
    <>
      <style>{STYLE}</style>
      <div className="ba">
        <Toast msg={toast.msg} show={toast.show} />
        {screen === 'welcome' && <WelcomeScreen onEnter={enterName} />}
        {screen === 'mode'    && <ModeScreen playerName={playerName} onSingle={goSingle} onCreate={createRoom} onJoin={() => setScreen('join')} />}
        {screen === 'join'    && <JoinScreen playerName={playerName} onJoin={joinRoom} onBack={() => setScreen('mode')} showToast={showToast} />}
        {screen === 'waiting' && (
          <WaitingRoom roomId={roomId} playerId={playerId} isHost={isHost}
            onStart={startGame} onBack={() => setScreen('mode')} showToast={showToast} />
        )}
        {screen === 'game' && (
          <GameScreen playerName={playerName} playerId={playerId}
            roomId={roomId} isMultiplayer={isMulti}
            initialPlayers={initPlayers} onLeave={leave} showToast={showToast} />
        )}
      </div>
    </>
  );
}
