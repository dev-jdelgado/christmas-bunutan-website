import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Gift, TreePine, Snowflake, Plus, Trash2, Users, Shuffle, ShieldCheck, RotateCcw, EyeOff, Copy, Check, LockKeyhole, ExternalLink } from "lucide-react";
import { api, isSupabaseConfigured } from "./supabase";
import "./style.css";

function App() {
  const [eventId, setEventId] = useState(new URLSearchParams(location.search).get("event") || "");
  const [event, setEvent] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [exclusions, setExclusions] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [tab, setTab] = useState("draw");
  const [adminPassword, setAdminPassword] = useState(sessionStorage.getItem("bunutan_admin_password") || "");
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [newName, setNewName] = useState("");
  const [giver, setGiver] = useState("");
  const [recipient, setRecipient] = useState("");
  const [selectedName, setSelectedName] = useState("");
  const [result, setResult] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [name, setName] = useState("Christmas Party 2026");
  const [budget, setBudget] = useState("500");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  const refreshPublic = async (id = eventId) => {
    if (!id) return;
    const data = await api("getEvent", { eventId: id });
    setEvent(data.event);
    setParticipants(data.participants || []);
    setName(data.event.name);
    setBudget(data.event.budget);
  };
  const refreshAdmin = async (id = eventId, key = adminPassword) => {
    const data = await api("adminList", { eventId: id, adminPassword: key });
    setEvent(data.event);
    setParticipants(data.participants || []);
    setExclusions(data.exclusions || []);
    setAssignments(data.assignments || []);
    setName(data.event.name);
    setBudget(data.event.budget);
    setAdminUnlocked(true);
    sessionStorage.setItem("bunutan_admin_password", key);
  };

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    if (eventId) refreshPublic().catch(e => setMessage(e.message));
  }, []);

  const run = async (fn, successMessage) => {
    setBusy(true); setMessage("");
    try { await fn(); if (successMessage) setMessage(successMessage); }
    catch (e) { setMessage(e.message || "Something went wrong."); }
    finally { setBusy(false); }
  };

  const createEvent = () => run(async () => {
    if (!adminPassword.trim()) throw new Error("Enter your organizer password.");
    const data = await api("createEvent", { name, budget, adminPassword });
    const id = data.event.id;
    setEventId(id);
    history.replaceState({}, "", `${location.pathname}?event=${id}`);
    await refreshAdmin(id, adminPassword);
    setTab("admin");
  }, "Your event has been created. Add participants and generate the draw.");

  const addParticipant = () => run(async () => {
    await api("addParticipant", { eventId, adminPassword, name: newName.trim() });
    setNewName(""); await refreshAdmin();
  });
  const removeParticipant = (person) => run(async () => {
    await api("removeParticipant", { eventId, adminPassword, name: person }); await refreshAdmin();
  });
  const addExclusion = () => run(async () => {
    await api("addExclusion", { eventId, adminPassword, giver, recipient }); setGiver(""); setRecipient(""); await refreshAdmin();
  });
  const removeExclusion = (id) => run(async () => {
    await api("removeExclusion", { eventId, adminPassword, exclusionId: id }); await refreshAdmin();
  });
  const saveEvent = () => run(async () => {
    await api("updateEvent", { eventId, adminPassword, name, budget }); await refreshAdmin();
  }, "Event settings saved.");
  const generate = () => run(async () => {
    await api("generateDraw", { eventId, adminPassword }); await refreshAdmin();
  }, "Bunutan generated and locked. Share the event link with everyone.");
  const reset = () => {
    if (!confirm("Reset the bunutan? All assignments and draw statuses will be cleared.")) return;
    run(async () => { await api("resetDraw", { eventId, adminPassword }); await refreshAdmin(); }, "Draw reset. You can now edit participants and exclusions.");
  };
  const draw = () => run(async () => {
    if (!selectedName) throw new Error("Please select your name.");
    const data = await api("draw", { eventId, name: selectedName });
    setResult(data.recipient); setRevealed(true);
    await refreshPublic();
  });
  const acknowledge = () => {
    setRevealed(false); setResult(""); setSelectedName("");
    setMessage("Your draw has been recorded. Keep your recipient a secret!");
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}?event=${eventId}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { setMessage("Copy the link from your browser address bar."); }
  };
  const openAdmin = async () => run(async () => { await refreshAdmin(); }, "Organizer controls unlocked.");

  if (!isSupabaseConfigured) return <SetupNotice />;
  return <div className="app-shell">
    <div className="snow snow-a">❄</div><div className="snow snow-b">✳</div><div className="snow snow-c">❄</div>
    <header className="topbar">
      <div className="brand"><span className="brand-icon"><TreePine size={22}/></span><span>CHRISTMAS <b>BUNUTAN</b></span></div>
      {eventId && <button className="share-btn" onClick={copyLink}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? "Copied" : "Share event"}</button>}
    </header>
    <main>
      <section className="hero">
        <div className="eyebrow"><Snowflake size={14}/> A LITTLE CHRISTMAS SURPRISE <Snowflake size={14}/></div>
        <h1>{event?.name || "Christmas Party 2026"}</h1>
        <p>One name, one surprise, one unforgettable Christmas.</p>
        <div className="hero-gift"><div className="gift-glow"></div><Gift size={58} strokeWidth={1.25}/><span className="spark spark-1">✦</span><span className="spark spark-2">✧</span></div>
        {event && <div className="budget-pill">🎁 Exchange gift budget: <b>₱{event.budget || "—"}</b></div>}
      </section>

      {eventId && <nav className="tabs">
        <button className={tab === "draw" ? "active" : ""} onClick={() => {setTab("draw");setMessage("");}}><Gift size={16}/> Participant bunutan</button>
        <button className={tab === "admin" ? "active" : ""} onClick={() => {setTab("admin");setMessage("");}}><Users size={16}/> Organizer</button>
      </nav>}
      {message && <div className="notice" role="status">{message}</div>}

      {!eventId ? <section className="panel admin-panel">
        <div className="panel-heading"><div><span className="eyebrow">ORGANIZER SETUP</span><h2>Create your event</h2></div><span className="admin-mark"><Gift size={19}/></span></div>
        <p className="intro">Create the event once, then share its link with everyone joining the exchange.</p>
        <label className="field-label">EVENT NAME</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="Christmas Party 2026"/>
        <label className="field-label">GIFT BUDGET (PHP)</label><input value={budget} onChange={e=>setBudget(e.target.value)} inputMode="numeric"/>
        <label className="field-label">ORGANIZER PASSWORD</label><input type="password" value={adminPassword} onChange={e=>setAdminPassword(e.target.value)} placeholder="Create a long password"/>
        <p className="helper">This is not a participant login. Keep the key private; it controls the event, participant list, and reset function.</p>
        <button className="primary-btn full" disabled={busy} onClick={createEvent}>Create Christmas bunutan <Gift size={18}/></button>
      </section> : tab === "draw" ? <section className="panel draw-panel">
        {!event ? <div className="empty-state"><div className="round-icon"><Gift size={28}/></div><h2>Loading the bunutan...</h2><p>Please wait while we load the event.</p></div>
        : !event.draw_generated ? <div className="empty-state"><div className="round-icon"><Gift size={28}/></div><h2>The gifts are waiting...</h2><p>The organizer hasn't generated the bunutan yet. Check back soon!</p></div>
        : revealed ? <div className="reveal-state"><div className="confetti">✦　✧　✦</div><div className="round-icon big"><Gift size={34}/></div><p className="eyebrow">YOUR SECRET RECIPIENT IS</p><h2 className="recipient-name">{result}</h2><p className="secret-note">Shhh... it's a secret! Don't tell anyone who you got.</p><button className="primary-btn" onClick={acknowledge}>I've memorized it <Check size={18}/></button></div>
        : <div className="select-state"><div className="round-icon"><Gift size={28}/></div><h2>Who's drawing today?</h2><p>Select your name below. Make sure nobody is looking at your screen!</p>
          <label className="field-label" htmlFor="participant">YOUR NAME</label>
          <select id="participant" value={selectedName} onChange={e=>setSelectedName(e.target.value)}><option value="">Select your name</option>{participants.map(p=><option key={p.name} value={p.name} disabled={!!p.drawn_at}>{p.name}{p.drawn_at ? " — Already drawn" : ""}</option>)}</select>
          <button className="primary-btn" disabled={!selectedName || busy} onClick={draw}>BUNOT NA! <Gift size={18}/></button>
          <p className="privacy"><EyeOff size={14}/> Your recipient is returned only to this draw request.</p>
          <div className="progress"><span>{participants.filter(p=>p.drawn_at).length} of {participants.length} participants have drawn</span><div className="progress-track"><i style={{width:`${participants.length ? participants.filter(p=>p.drawn_at).length/participants.length*100 : 0}%`}}/></div></div>
        </div>}
      </section> : <section className="panel admin-panel">
        {!adminUnlocked ? <div className="unlock-box"><div className="round-icon"><LockKeyhole size={27}/></div><h2>Organizer access</h2><p>Enter your private password to manage this event.</p><label className="field-label">ORGANIZER PASSWORD</label><input type="password" value={adminPassword} onChange={e=>setAdminPassword(e.target.value)} placeholder="Enter organizer password"/><button className="primary-btn full" disabled={busy} onClick={openAdmin}>Unlock organizer controls <LockKeyhole size={17}/></button></div>
        : <>
          <div className="panel-heading"><div><span className="eyebrow">EVENT MANAGEMENT</span><h2>Organizer corner</h2></div><span className="admin-mark"><ShieldCheck size={19}/></span></div>
          <div className="form-grid"><div><label className="field-label">EVENT NAME</label><input value={name} onChange={e=>setName(e.target.value)}/></div><div><label className="field-label">GIFT BUDGET (PHP)</label><input value={budget} onChange={e=>setBudget(e.target.value)} inputMode="numeric"/></div></div>
          <button className="secondary-btn" onClick={saveEvent} disabled={busy}>Save event settings</button>
          <div className="section-title"><h3>Participants <span className="count">{participants.length}</span></h3></div>
          <div className="add-row"><input value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>e.key==="Enter" && addParticipant()} placeholder="Enter participant's name"/><button className="add-btn" onClick={addParticipant} disabled={busy}><Plus size={18}/> Add</button></div>
          <div className="participant-list">{participants.length ? participants.map(p=><div className="participant" key={p.id}><span className="avatar">{p.name.charAt(0).toUpperCase()}</span><span>{p.name}</span>{p.drawn_at && <span className="drawn-tag">Drawn</span>}<button className="icon-btn" aria-label={`Remove ${p.name}`} disabled={event.draw_generated || busy} onClick={()=>removeParticipant(p.name)}><Trash2 size={16}/></button></div>) : <p className="muted">No participants added yet.</p>}</div>
          <div className="section-title exclusion-title"><h3>Exclusion rules</h3><span className="optional">OPTIONAL</span></div>
          <p className="helper">Example: Alex cannot draw Sam. Add the reverse rule too if neither should draw the other.</p>
          <div className="exclusion-row"><select value={giver} onChange={e=>setGiver(e.target.value)}><option value="">Who cannot draw...</option>{participants.map(p=><option key={p.id} value={p.name}>{p.name}</option>)}</select><span className="arrow">→</span><select value={recipient} onChange={e=>setRecipient(e.target.value)}><option value="">...this person</option>{participants.map(p=><option key={p.id} value={p.name}>{p.name}</option>)}</select><button className="add-rule" onClick={addExclusion} disabled={busy}><Plus size={17}/></button></div>
          {exclusions.map(x=><div className="rule" key={x.id}><span>{x.giver_name} <b>cannot draw</b> {x.recipient_name}</span><button className="icon-btn" disabled={event.draw_generated || busy} onClick={()=>removeExclusion(x.id)}><Trash2 size={15}/></button></div>)}
          <div className="admin-actions">
            {!event.draw_generated ? <button className="primary-btn full" disabled={busy || participants.length<2} onClick={generate}><Shuffle size={18}/> Generate and lock bunutan</button>
            : <><div className="locked-banner"><ShieldCheck size={17}/> Draw generated and locked. {participants.filter(p=>p.drawn_at).length}/{participants.length} revealed.</div>
              <div className="section-title"><h3>Assignments (organizer only)</h3></div>
              {assignments.map(a=><div className="rule assignment" key={a.id}><span><b>{a.giver_name}</b> → {a.recipient_name}</span></div>)}
              <button className="secondary-btn" onClick={reset} disabled={busy}><RotateCcw size={16}/> Reset draw</button></>}
          </div>
          <p className="admin-warning"><EyeOff size={14}/> Keep this password private. Participants should only use the Participant bunutan tab.</p>
          <button className="text-link" onClick={()=>{setAdminUnlocked(false);sessionStorage.removeItem("bunutan_admin_password");setAdminPassword("");}}>Lock organizer controls</button>
        </>}
      </section>}
      <footer><span>MADE WITH <b>♥</b> FOR THE HOLIDAYS</span><span>🎄 MERRY CHRISTMAS!</span></footer>
    </main>
  </div>;
}

function SetupNotice() {
  return <div className="setup-screen"><div className="setup-card"><div className="round-icon"><TreePine size={30}/></div><h1>One quick setup step</h1><p>Connect your Supabase project before using the online bunutan.</p><ol><li>Copy <code>.env.example</code> to <code>.env</code>.</li><li>Add your Supabase Project URL and anon key.</li><li>Follow the database and Edge Function setup in <code>README.md</code>.</li><li>Restart the development server.</li></ol><p className="helper">The website is ready, but it cannot save shared event data until Supabase is connected.</p></div></div>;
}

createRoot(document.getElementById("root")).render(<App />);
