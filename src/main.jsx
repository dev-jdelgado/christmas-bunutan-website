import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Gift, TreePine, Snowflake, Plus, Trash2, Users, Shuffle, ShieldCheck, RotateCcw, EyeOff, Copy, Check, LockKeyhole, ExternalLink, X, Pencil } from "lucide-react";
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
  const [wishlistName, setWishlistName] = useState("");
  const [wishlistData, setWishlistData] = useState(null);
  const [allWishlists, setAllWishlists] = useState([]);
  const [giftName, setGiftName] = useState("");
  const [onlineShopUrl, setOnlineShopUrl] = useState("");
  const [editingLinkFor, setEditingLinkFor] = useState("");
  const [editingLinkValue, setEditingLinkValue] = useState("");
  const [addGiftModalOpen, setAddGiftModalOpen] = useState(false);
  const [editingGiftId, setEditingGiftId] = useState("");
  const [editingGiftName, setEditingGiftName] = useState("");
  const [editingGiftUrl, setEditingGiftUrl] = useState("");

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
  const fetchAllWishlists = async () => {
    const data = await api("getAllWishlists", { eventId });
    setAllWishlists(data.wishlists || []);
  };
  const loadAllWishlists = () => run(fetchAllWishlists);
  const addWishlistGift = () => run(async () => {
    const gift = giftName.trim();
    if (!wishlistName) throw new Error("Select your name before editing your wishlist.");
    if (!gift) throw new Error("Enter a gift name first.");
    await api("addWishlistItem", { eventId, name: wishlistName, giftName: gift, onlineShopUrl: onlineShopUrl.trim() });
    await fetchAllWishlists();
    setGiftName("");
    setOnlineShopUrl("");
  }, "Gift added to your wishlist.");
  const saveWishlistGift = (itemId) => run(async () => {
    const gift = editingGiftName.trim();
    if (!wishlistName || !gift) throw new Error("Enter a gift name first.");
    await api("updateWishlistItem", { eventId, name: wishlistName, itemId, giftName: gift, onlineShopUrl: editingGiftUrl.trim() });
    await fetchAllWishlists();
    setEditingGiftId("");
    setEditingGiftName("");
    setEditingGiftUrl("");
  }, "Wishlist item updated.");

  const saveWishlistLink = (itemId) => run(async () => {
    await api("updateWishlistLink", { eventId, name: wishlistName, itemId, onlineShopUrl: editingLinkValue.trim() });
    await fetchAllWishlists();
    setEditingLinkFor("");
    setEditingLinkValue("");
  }, "Online shop link saved.");
  const removeWishlistGift = (itemId) => run(async () => {
    await api("removeWishlistItem", { eventId, name: wishlistName, itemId });
    await fetchAllWishlists();
  }, "Gift removed from your wishlist.");

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}?event=${eventId}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    catch { setMessage("Copy the link from your browser address bar."); }
  };
  const openAdmin = async () => run(async () => { await refreshAdmin(); }, "Organizer controls unlocked.");

  if (!isSupabaseConfigured) return <SetupNotice />;
  return <div className="app-shell">
    <div className="snow snow-a">❄</div><div className="snow snow-b">✳</div><div className="snow snow-c">❄</div>
    <header className="topbar">
      {eventId && <button className="share-btn" onClick={copyLink}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? "Copied" : "Share event"}</button>}
    </header>
    <main>
      <section className="hero">
        <h1>{event?.name || "Christmas Party 2026"}</h1>
        <div className="hero-gift"><div className="gift-glow"></div><Gift size={58} strokeWidth={1.25}/><span className="spark spark-1">✦</span><span className="spark spark-2">✧</span></div>
        {event && <div className="budget-pill">🎁 Exchange gift budget: <b>₱{event.budget || "—"}</b></div>}
      </section>

      {eventId && <nav className="tabs">
        <button className={tab === "draw" ? "active" : ""} onClick={() => {setTab("draw");setMessage("");}}><Gift size={16}/> Participant bunutan</button>
        <button className={tab === "wishlist" ? "active" : ""} onClick={() => {setTab("wishlist");setMessage("");loadAllWishlists();}}><Gift size={16}/> Wishlists</button>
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
      </section> : tab === "draw" ? <section className="panel draw-panel"><>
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
      </> </section> : tab === "wishlist" ? <section className="panel wishlist-panel">
        {!event?.draw_generated ? <div className="empty-state"><div className="round-icon"><Gift size={28}/></div><h2>Wishlists are not open yet</h2><p>The organizer needs to generate the bunutan before participants can add gift ideas.</p></div>
        : <>
          <div className="wishlist-heading"><div><span className="eyebrow">SHARE THE CHRISTMAS SPIRIT</span><h2>Wishlists</h2></div><Gift size={23}/></div>
          <p className="wishlist-intro">Everyone can view all wishlists. Select your name to add or remove your own gift ideas.</p>
          <button className="primary-btn wishlist-open-modal" type="button" onClick={()=>{setGiftName("");setOnlineShopUrl("");setEditingGiftId("");setAddGiftModalOpen(true);}}>
            <Gift size={17}/> Select name & manage wishlist
          </button>
          <p className="muted wishlist-manage-hint">Choose a participant inside the manager to add, edit, or remove gifts.</p>
          <div className="section-title public-wishlist-title"><h3>Everyone's Wishlists</h3><span className="count">{allWishlists.length} participants</span></div>
          <div className="public-wishlist-grid">
            {allWishlists.map(list=><div className="wishlist-card" key={list.participantId}>
              <div className="section-title"><h3>{list.participantName}</h3><span className="count">{list.items.length}</span></div>
              {list.items.length ? <div className="wishlist-items">{list.items.map(item=><div className="wishlist-item" key={item.id}><Gift size={15}/><div className="wishlist-item-content"><span>{item.gift_name}</span>{item.online_shop_url && <a className="shop-link" href={item.online_shop_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/> View online shop</a>}</div></div>)}</div> : <p className="muted">No gift ideas added yet.</p>}
            </div>)}
          </div>
          {addGiftModalOpen && <div className="wishlist-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setAddGiftModalOpen(false);}}>
            <section className="wishlist-modal wishlist-manager-modal" role="dialog" aria-modal="true" aria-labelledby="wishlist-modal-title">
              <div className="wishlist-modal-header">
                <div><span className="eyebrow">COMMUNITY CHRISTMAS WISHLIST</span><h2 id="wishlist-modal-title">Manage a wishlist</h2></div>
                <button className="wishlist-modal-close" type="button" aria-label="Close" onClick={()=>setAddGiftModalOpen(false)}><X size={19}/></button>
              </div>
              <label className="field-label" htmlFor="wishlist-participant-modal">SELECT PARTICIPANT NAME</label>
              <select id="wishlist-participant-modal" value={wishlistName} onChange={e=>{setWishlistName(e.target.value);setGiftName("");setOnlineShopUrl("");setEditingGiftId("");setEditingGiftName("");setEditingGiftUrl("");}}>
                <option value="">Choose your name</option>
                {participants.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}
              </select>
              {wishlistName ? <>
                <div className="wishlist-modal-section-title">
                  <div><span className="eyebrow">GIFT IDEAS</span><h3>{wishlistName}'s wishlist</h3></div>
                  <span className="count">{(allWishlists.find(w=>w.participantName===wishlistName)?.items || []).length} gifts</span>
                </div>
                <div className="wishlist-modal-items">
                  {(allWishlists.find(w=>w.participantName===wishlistName)?.items || []).length ? (allWishlists.find(w=>w.participantName===wishlistName)?.items || []).map(item=>
                    <div className="wishlist-modal-item" key={item.id}>
                      {editingGiftId===item.id ? <>
                        <label className="field-label">GIFT NAME</label>
                        <input value={editingGiftName} maxLength={100} onChange={e=>setEditingGiftName(e.target.value)} placeholder="Gift name"/>
                        <label className="field-label">ONLINE SHOP LINK <span className="optional">OPTIONAL</span></label>
                        <input type="url" inputMode="url" value={editingGiftUrl} maxLength={2048} onChange={e=>setEditingGiftUrl(e.target.value)} placeholder="https://example.com/product"/>
                        <div className="wishlist-modal-item-actions">
                          <button className="add-btn" type="button" onClick={()=>saveWishlistGift(item.id)} disabled={busy || !editingGiftName.trim()}>Save changes</button>
                          <button className="text-link" type="button" onClick={()=>setEditingGiftId("")}>Cancel</button>
                        </div>
                      </> : <div className="wishlist-modal-item-row">
                        <div className="wishlist-modal-item-name"><Gift size={16}/><div><strong>{item.gift_name}</strong>{item.online_shop_url && <a className="shop-link" href={item.online_shop_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/> View online shop</a>}</div></div>
                        <div className="wishlist-modal-item-actions">
                          <button className="wishlist-action-btn" type="button" aria-label={`Edit ${item.gift_name}`} onClick={()=>{setEditingGiftId(item.id);setEditingGiftName(item.gift_name);setEditingGiftUrl(item.online_shop_url || "");}}><Pencil size={15}/><span>Edit</span></button>
                          <button className="wishlist-action-btn danger" type="button" aria-label={`Delete ${item.gift_name}`} onClick={()=>removeWishlistGift(item.id)} disabled={busy}><Trash2 size={15}/><span>Delete</span></button>
                        </div>
                      </div>}
                    </div>
                  ) : <p className="muted wishlist-modal-empty">No gifts added yet. Add the first one below.</p>}
                </div>
                <div className="wishlist-modal-add-section">
                  <div className="wishlist-modal-section-title compact"><div><span className="eyebrow">ADD SOMETHING NEW</span><h3>Add a gift</h3></div></div>
                  <label className="field-label" htmlFor="wishlist-gift-name">GIFT NAME</label>
                  <input id="wishlist-gift-name" value={giftName} maxLength={100} onChange={e=>setGiftName(e.target.value)} onKeyDown={e=>e.key==="Enter" && !busy && giftName.trim() && addWishlistGift()} placeholder="What would you like to receive?"/>
                  <label className="field-label shop-link-label" htmlFor="wishlist-shop-link">ONLINE SHOP LINK <span className="optional">OPTIONAL</span></label>
                  <input id="wishlist-shop-link" type="url" inputMode="url" value={onlineShopUrl} maxLength={2048} onChange={e=>setOnlineShopUrl(e.target.value)} placeholder="https://example.com/product"/>
                  <div className="wishlist-modal-actions"><button className="add-btn" type="button" onClick={addWishlistGift} disabled={busy || !giftName.trim()}><Plus size={16}/> Add gift</button></div>
                </div>
              </> : <p className="muted wishlist-modal-empty">Select a participant to view and manage their wishlist.</p>}
            </section>
          </div>}
          <p className="wishlist-disclaimer"><EyeOff size={13}/> Wishlists are public to everyone with the event link. Name selection does not verify identity.</p>
        </>}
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
      <footer><span>MADE BY <b>JUSWA</b> </span><span>🎄 MERRY CHRISTMAS!</span></footer>
    </main>
  </div>;
}

function SetupNotice() {
  return <div className="setup-screen"><div className="setup-card"><div className="round-icon"><TreePine size={30}/></div><h1>One quick setup step</h1><p>Connect your Supabase project before using the online bunutan.</p><ol><li>Copy <code>.env.example</code> to <code>.env</code>.</li><li>Add your Supabase Project URL and anon key.</li><li>Follow the database and Edge Function setup in <code>README.md</code>.</li><li>Restart the development server.</li></ol><p className="helper">The website is ready, but it cannot save shared event data until Supabase is connected.</p></div></div>;
}

createRoot(document.getElementById("root")).render(<App />);
