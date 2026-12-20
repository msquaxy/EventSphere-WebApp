import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarDays, Check, CircleDollarSign, InfinityIcon, LoaderCircle, MapPin, Save, Send, Sparkles, Ticket, UsersRound } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { getEvent, saveEvent } from "../services/firestore.js";
import { errorMessage, haversineKm, isHttpsUrl, toDate, unlimitedCapacityValue } from "../lib/format.js";
import { citiesInRegion, phRegions, regionForCity } from "../lib/philippines.js";
import Loading from "../components/Loading.jsx";
import VenuePicker from "../components/VenuePicker.jsx";

const venueDriftKm = 30;
const defaultCapacity = 50;
const defaultPriceCentavos = 25000;
const cityCentreCache = new Map();

async function cityCentre(token, city) {
  const key = String(city || "").toLowerCase();
  if (cityCentreCache.has(key)) return cityCentreCache.get(key);
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(`${city}, Philippines`)}.json?access_token=${encodeURIComponent(token)}&country=ph&limit=1&types=place,locality,district`;
  let centre = null;
  try {
    const response = await fetch(url);
    const data = response.ok ? await response.json() : null;
    centre = data?.features?.[0]?.center ?? null;
  } catch {
    centre = null;
  }
  cityCentreCache.set(key, centre);
  return centre;
}

function shortenPlaceName(place) {
  const house = place.address_number ? `${place.address_number} ` : "";
  if (place.text) return `${house}${place.text}`.trim();
  return String(place.place_name || "").split(",")[0];
}

async function labelForPoint(token, lat, lng) {
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng.toFixed(5)}%2C${lat.toFixed(5)}.json?access_token=${encodeURIComponent(token)}&country=ph&limit=1`;
  try {
    const response = await fetch(url);
    const data = response.ok ? await response.json() : null;
    const place = data?.features?.[0];
    return place ? { short: shortenPlaceName(place), full: place.place_name } : null;
  } catch {
    return null;
  }
}

const coverOptions = [
  { label: "Community", value: "/images/community.jpg" },
  { label: "Live music", value: "/images/night-market.jpg" },
  { label: "Workshop", value: "/images/pottery-workshop-v2.jpg" },
  { label: "Food", value: "/images/food-market.jpg" },
  { label: "Tech", value: "/images/tech-workshop.jpg" },
];

function localInput(date) {
  const value = new Date(date);
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}

export default function EventEditor() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const start = useMemo(() => { const date = new Date(); date.setDate(date.getDate() + 7); date.setHours(18, 0, 0, 0); return date; }, []);
  const end = useMemo(() => { const date = new Date(start); date.setHours(21, 0, 0, 0); return date; }, [start]);
  const [form, setForm] = useState({ title: "", category: "Music", summary: "", description: "", venueName: "", address: "", city: "Manila", region: phRegions[0].name, startAt: localInput(start), endAt: localInput(end), capacity: defaultCapacity, priceCentavos: defaultPriceCentavos, hitPayPaymentLink: "", lat: null, lng: null, coverImage: "/images/community.jpg", status: "draft" });
  const [paidMode, setPaidMode] = useState(true);
  const [capacityUnlimited, setCapacityUnlimited] = useState(false);
  const [loading, setLoading] = useState(Boolean(eventId));
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pinnedLabel, setPinnedLabel] = useState("");
  const [cityCoord, setCityCoord] = useState(null);

  useEffect(() => {
    if (!eventId) return;
    getEvent(eventId).then((event) => {
      if (!event || event.organizerId !== user.id) { setError("This event could not be found or is not yours to edit."); setLoading(false); return; }
      const region = event.region || regionForCity(event.city);
      const regionCities = citiesInRegion(region);
      setForm({ ...form, ...event, region, city: event.city || regionCities[0], startAt: localInput(toDate(event.startAt)), endAt: localInput(toDate(event.endAt)) });
      setPaidMode(Number(event.priceCentavos) > 0);
      setCapacityUnlimited(Boolean(event.capacityUnlimited));
      if (Number.isFinite(event.lat) && Number.isFinite(event.lng)) setPinnedLabel(event.address || `${event.city}, ${region}`);
      setLoading(false);
    }).catch((err) => { setError(errorMessage(err)); setLoading(false); });
  }, [eventId, user.id]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const completion = [form.title, form.summary, form.description, form.venueName, Number.isFinite(form.lat), form.startAt, form.endAt].filter(Boolean).length;
  const hasPin = Number.isFinite(form.lat) && Number.isFinite(form.lng);
  const driftKm = hasPin && cityCoord ? haversineKm({ lat: cityCoord[1], lng: cityCoord[0] }, { lat: form.lat, lng: form.lng }) : null;

  useEffect(() => {
    const token = import.meta.env.VITE_MAPBOX_TOKEN;
    if (!token || !form.city) return undefined;
    let active = true;
    cityCentre(token, form.city).then((centre) => { if (active) setCityCoord(centre); });
    return () => { active = false; };
  }, [form.city]);
  const cityOptions = useMemo(() => {
    const list = citiesInRegion(form.region);
    return form.city && !list.includes(form.city) ? [form.city, ...list] : list;
  }, [form.region, form.city]);
  const changeRegion = (region) => setForm((current) => {
    const list = citiesInRegion(region);
    return { ...current, region, city: list.includes(current.city) ? current.city : list[0] || current.city };
  });

  const choosePaid = (paid) => {
    setPaidMode(paid);
    if (paid) {
      if (!(Number(form.priceCentavos) > 0)) update("priceCentavos", defaultPriceCentavos);
      return;
    }
    setForm((current) => ({ ...current, priceCentavos: 0, hitPayPaymentLink: "" }));
  };

  const chooseCapacityUnlimited = (unlimited) => {
    setCapacityUnlimited(unlimited);
    if (unlimited || Number(form.capacity) < unlimitedCapacityValue) return;
    const alreadyBooked = (form.soldCount || 0) + (form.reservedCount || 0);
    update("capacity", Math.max(defaultCapacity, alreadyBooked));
  };

  const validate = (publishing) => {
    if (!form.title.trim() || !form.summary.trim() || !form.description.trim()) return "Add a title, short summary, and full event description.";
    if (!form.venueName.trim()) return "Add the venue name.";
    const startDate = new Date(form.startAt); const endDate = new Date(form.endAt);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) return "The end time must be after the start time.";
    const priceCentavos = Math.round(Number(form.priceCentavos) || 0);
    if (priceCentavos < 0) return "Ticket price cannot be negative.";
    if (paidMode && !priceCentavos) return "Add a ticket price above ₱0, or switch this event to free entry.";
    if (!capacityUnlimited) {
      if (Number(form.capacity) < 1) return "Enter a capacity of at least 1 guest, or choose no capacity limit.";
      if (Number(form.capacity) < (form.soldCount || 0) + (form.reservedCount || 0)) return "Capacity cannot be lower than tickets already sold or reserved.";
    }
    if (publishing && !hasPin) return "Tap the map to pin where your event is held before publishing.";
    if (publishing && paidMode && (!priceCentavos || !isHttpsUrl(form.hitPayPaymentLink))) return "Add a ticket price above ₱0 and an HTTPS HitPay payment link before publishing a paid event.";
    if (publishing && startDate < new Date()) return "Published events need a future start date.";
    return "";
  };

  const submit = async (status) => {
    const publishing = status === "published";
    const validation = validate(publishing);
    if (validation) return setError(validation);
    setSaving(status); setError(""); setNotice("");
    try {
      const payload = { ...form, title: form.title.trim(), summary: form.summary.trim(), description: form.description.trim(), venueName: form.venueName.trim(), address: form.address.trim(), city: form.city.trim(), region: form.region, startAt: new Date(form.startAt), endAt: new Date(form.endAt), capacity: capacityUnlimited ? unlimitedCapacityValue : Math.round(Number(form.capacity)), capacityUnlimited, priceCentavos: paidMode ? Math.round(Number(form.priceCentavos)) : 0, hitPayPaymentLink: paidMode ? form.hitPayPaymentLink.trim() : "", lat: hasPin ? form.lat : null, lng: hasPin ? form.lng : null, coverImage: form.coverImage.trim() || "/images/community.jpg", status, organizerId: user.id, organizerName: user.fullName, ...(!eventId && { soldCount: 0, reservedCount: 0 }), eventStartLabel: form.startAt };
      await saveEvent(eventId, payload);
      navigate(`/organizer?saved=${publishing ? "published" : "draft"}`);
    } catch (err) { setError(errorMessage(err)); setSaving(""); }
  };

  const pinVenue = async ({ lat, lng }) => {
    update("lat", lat);
    update("lng", lng);
    setPinnedLabel(`${form.city}, ${form.region}`);
    setNotice("");
    const token = import.meta.env.VITE_MAPBOX_TOKEN;
    if (!token) return;
    const label = await labelForPoint(token, lat, lng);
    if (!label) return;
    update("address", label.short);
    setPinnedLabel(label.full);
    setNotice(`Venue pinned to ${label.full}.`);
  };

  if (loading) return <Loading label="Loading your event…" />;

  return (
    <div className="editor-page page-shell">
      <Link className="back-link" to="/organizer"><ArrowLeft size={16} /> Back to studio</Link>
      <div className="editor-heading"><div><span className="section-kicker">{eventId ? "EDIT EVENT" : "NEW EVENT"}</span><h1>{eventId ? "Polish the details." : "Let’s bring people together."}</h1><p>{eventId ? "Keep your event page accurate and your guests in the loop." : "Start with the essentials. You can save a draft and come back anytime."}</p></div><div className="draft-actions"><button className="button button-outline" onClick={() => submit("draft")} disabled={Boolean(saving)}><Save size={16} /> Save draft</button><button className="button button-dark" onClick={() => submit("published")} disabled={Boolean(saving)}>{saving ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}{saving ? "Saving…" : eventId && form.status === "published" ? "Update event" : "Publish event"}</button></div></div>
      <div className="editor-progress"><span style={{ width: `${(completion / 7) * 100}%` }} /><small>{completion} of 7 essentials added</small></div>
      {error && <div className="notice notice-error">{error}</div>}
      {notice && <div className="notice notice-info">{notice}</div>}
      <div className="editor-layout">
        <div className="editor-form">
          <section className="editor-card"><div className="editor-card-heading"><span>01</span><div><h2>The basics</h2><p>Give people a reason to stop scrolling.</p></div></div><div className="editor-fields"><label>Event title<input value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="e.g. Manila After Dark: Night Market" maxLength={90} /></label><label>Category<select value={form.category} onChange={(event) => update("category", event.target.value)}>{["Music", "Food", "Arts", "Markets", "Wellness", "Tech", "Community"].map((category) => <option key={category}>{category}</option>)}</select></label><label>Short summary<textarea rows={2} value={form.summary} onChange={(event) => update("summary", event.target.value)} placeholder="One or two sentences that capture the vibe." maxLength={180} /><small>{form.summary.length}/180 characters</small></label><label>Full description<textarea rows={6} value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="What will guests experience? Include what to bring, who it’s for, and the schedule." /></label></div></section>
          <section className="editor-card"><div className="editor-card-heading"><span>02</span><div><h2>When & where</h2><p>Make it easy to plan the perfect night out.</p></div></div><div className="editor-fields"><div className="form-row"><label>Starts<input type="datetime-local" value={form.startAt} onChange={(event) => update("startAt", event.target.value)} /></label><label>Ends<input type="datetime-local" value={form.endAt} onChange={(event) => update("endAt", event.target.value)} /></label></div><label>Venue name<input value={form.venueName} onChange={(event) => update("venueName", event.target.value)} placeholder="e.g. The Laneway Creative Space" /></label><div className="form-row"><label>Region<select value={form.region} onChange={(event) => changeRegion(event.target.value)}>{phRegions.map((region) => <option key={region.name} value={region.name}>{`${region.name} · ${region.label}`}</option>)}</select></label><label>City<select value={form.city} onChange={(event) => update("city", event.target.value)}>{cityOptions.map((city) => <option key={city}>{city}</option>)}</select></label></div><div className="venue-pin"><p className="venue-pin-status"><MapPin size={14} /> {hasPin ? `Pinned to ${pinnedLabel || `${form.city}, ${form.region}`}` : "Tap the map, then drag the pin onto your venue."}</p><VenuePicker value={hasPin ? { lat: form.lat, lng: form.lng } : null} centre={cityCoord} onChange={pinVenue} />{driftKm !== null && driftKm > venueDriftKm && <p className="venue-pin-warn">Your pin sits about {Math.round(driftKm)} km from {form.city}. Check the region and city if that is wrong.</p>}</div></div></section>
          <section className="editor-card"><div className="editor-card-heading"><span>03</span><div><h2>Tickets & capacity</h2><p>Choose how guests pay and how many you’ll welcome.</p></div></div><div className="editor-fields"><div className="field-choice"><span>Ticket type</span><div className="field-choice-options"><button type="button" className={paidMode ? "" : "selected"} aria-pressed={!paidMode} onClick={() => choosePaid(false)}><Ticket size={15} />Free entry</button><button type="button" className={paidMode ? "selected" : ""} aria-pressed={paidMode} onClick={() => choosePaid(true)}><CircleDollarSign size={15} />Paid tickets</button></div><small>{paidMode ? "Guests pay through your HitPay link and you confirm each booking." : "Guests reserve tickets at no cost. No payment link needed."}</small></div>{paidMode && <label>Ticket price (PHP)<input type="number" min="1" step="1" value={(form.priceCentavos || 0) / 100} onChange={(event) => update("priceCentavos", Math.round(Number(event.target.value) * 100))} /><small>Price for one ticket, in Philippine pesos.</small></label>}{paidMode && <label>HitPay payment link<input type="url" inputMode="url" value={form.hitPayPaymentLink || ""} onChange={(event) => update("hitPayPaymentLink", event.target.value)} placeholder="https://..." /><small>Paste a reusable HitPay link that lets guests enter their payment amount. Match the amount shown after they request tickets.</small></label>}<div className="field-choice"><span>Capacity</span><div className="field-choice-options"><button type="button" className={capacityUnlimited ? "" : "selected"} aria-pressed={!capacityUnlimited} onClick={() => chooseCapacityUnlimited(false)}><UsersRound size={15} />Limited capacity</button><button type="button" className={capacityUnlimited ? "selected" : ""} aria-pressed={capacityUnlimited} onClick={() => chooseCapacityUnlimited(true)}><InfinityIcon size={15} />No capacity needed</button></div><small>{capacityUnlimited ? "Tickets stay available until the event ends. Guests can still request up to 6 per booking." : "Maximum guests who can book a ticket before you sell out."}</small></div>{!capacityUnlimited && <label>Capacity<input type="number" min="1" step="1" value={form.capacity} onChange={(event) => update("capacity", event.target.value)} /><small>{(form.soldCount || 0) + (form.reservedCount || 0) ? `${(form.soldCount || 0) + (form.reservedCount || 0)} ticket${(form.soldCount || 0) + (form.reservedCount || 0) === 1 ? "" : "s"} already sold or reserved.` : "You can change this as your plans grow."}</small></label>}{paidMode && <div className="info-callout"><Sparkles size={18} /><p>Paid bookings are confirmed manually. Verify the exact amount in your HitPay account before confirming an order; EventSphere does not receive automatic payment updates.</p></div>}</div></section>
        </div>
        <aside className="editor-sidebar"><section className="editor-card cover-card"><div className="editor-card-heading"><span>04</span><div><h2>Cover image</h2><p>Make a great first impression.</p></div></div><div className="cover-preview"><img src={form.coverImage || "/images/community.jpg"} alt="Event cover preview" /></div><label>Cover image URL<input type="text" inputMode="url" value={form.coverImage} onChange={(event) => update("coverImage", event.target.value)} placeholder="https://example.com/cover.jpg" /><small>Paste a public image URL or choose a cover below.</small></label><p className="cover-label">Or choose a cover</p><div className="cover-options">{coverOptions.map((cover) => <button key={cover.value} className={form.coverImage === cover.value ? "selected" : ""} onClick={() => update("coverImage", cover.value)}><img src={cover.value} alt={cover.label} />{form.coverImage === cover.value && <span><Check size={13} /></span>}</button>)}</div></section><section className="preview-card"><div className="preview-card-image"><img src={form.coverImage} alt="" /><span>{form.category}</span></div><div><small>LIVE PREVIEW</small><h3>{form.title || "Your event title"}</h3><p><CalendarDays size={14} /> {form.startAt ? new Date(form.startAt).toLocaleDateString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Date not set"}</p><p><MapPin size={14} /> {form.venueName || "Venue to be announced"}</p></div></section><div className="publishing-note"><strong>Before you publish</strong><p>Double-check your date, venue, ticket price, and capacity. You can edit these details later.</p></div></aside>
      </div>
    </div>
  );
}
