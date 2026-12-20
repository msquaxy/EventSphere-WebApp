import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Compass, Cpu, Dumbbell,
  Globe, HeartHandshake, Map, MapPin, Music2, Palette, Search, ShieldCheck, ShoppingBag,
  SlidersHorizontal, Sparkles, Ticket, Utensils, UsersRound,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { addSavedEvent, removeSavedEvent, subscribePublishedEvents, subscribeSavedEvents } from "../services/firestore.js";
import { errorMessage, haversineKm, toDate } from "../lib/format.js";
import { citiesInRegion, phRegions, regionForCity } from "../lib/philippines.js";
import EventCard from "../components/EventCard.jsx";
import EventMap from "../components/EventMap.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Loading from "../components/Loading.jsx";

const pluralize = (count, singular, plural) => (count === 1 ? singular : plural);

const categories = [
  { name: "All events", icon: Sparkles },
  { name: "Music", icon: Music2 },
  { name: "Food", icon: Utensils },
  { name: "Arts", icon: Palette },
  { name: "Markets", icon: ShoppingBag },
  { name: "Wellness", icon: Dumbbell },
  { name: "Tech", icon: Cpu },
];

export default function Home() {
  const { user, isAuthenticated, firebaseReady } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [category, setCategory] = useState(searchParams.get("category") || "All events");
  const [dateFilter, setDateFilter] = useState("all");
  const [region, setRegion] = useState("All regions");
  const [city, setCity] = useState("All cities");
  const [mapView, setMapView] = useState(false);
  const [saved, setSaved] = useState([]);
  const [notice, setNotice] = useState("");
  const [coordinates, setCoordinates] = useState(null);
  const [radius, setRadius] = useState(25);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!firebaseReady) {
      setLoading(false);
      setLoadError("Add your Firebase web configuration to frontend/.env.local to load live events.");
      return undefined;
    }
    return subscribePublishedEvents((items) => {
      setEvents(items);
      setLoading(false);
    }, (error) => {
      setLoadError(errorMessage(error, "Could not load events."));
      setLoading(false);
    });
  }, [firebaseReady]);

  useEffect(() => {
    let unsubscribe;
    try {
      const local = JSON.parse(localStorage.getItem("eventsphere-saved") || "[]");
      setSaved(local);
    } catch { setSaved([]); }
    if (user) unsubscribe = subscribeSavedEvents(user.id, setSaved, () => {});
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    const incoming = searchParams.get("category");
    if (incoming) setCategory(incoming);
  }, [searchParams]);

  const filteredEvents = useMemo(() => {
    const now = new Date();
    const endOfToday = new Date(now); endOfToday.setHours(23, 59, 59, 999);
    const endOfWeek = new Date(now); endOfWeek.setDate(endOfWeek.getDate() + 7);
    const endOfMonth = new Date(now); endOfMonth.setMonth(endOfMonth.getMonth() + 1);
    return events.filter((event) => {
      const start = toDate(event.startAt);
      if (!start || start < now) return false;
      if (category !== "All events" && event.category !== category) return false;
      if (region !== "All regions" && (event.region || regionForCity(event.city)) !== region) return false;
      if (city !== "All cities" && event.city !== city) return false;
      if (dateFilter === "today" && (!start || start > endOfToday)) return false;
      if (dateFilter === "week" && (!start || start > endOfWeek)) return false;
      if (dateFilter === "month" && (!start || start > endOfMonth)) return false;
      if (coordinates && haversineKm(coordinates, event) > radius) return false;
      return true;
    });
  }, [events, category, region, city, dateFilter, coordinates, radius]);

  const cityOptions = useMemo(() => citiesInRegion(region), [region]);

  const loadingEvents = loading && events.length === 0;
  const communityStats = useMemo(() => {
    const now = new Date();
    const live = events.filter((event) => event.status === "published");
    const upcoming = live.filter((event) => toDate(event.startAt) > now);
    return {
      events: upcoming.length,
      hosts: new Set(upcoming.map((event) => event.organizerId).filter(Boolean)).size,
      tickets: live.reduce((total, event) => total + (event.soldCount || 0), 0),
      ready: !loading || events.length > 0,
    };
  }, [events, loading]);

  const selectCategory = (name) => {
    setCategory(name);
    if (name === "All events") setSearchParams({});
    else setSearchParams({ category: name });
  };

  const changeRegion = (name) => {
    setRegion(name);
    setCoordinates(null);
    setCity((current) => (name !== "All regions" && citiesInRegion(name).includes(current) ? current : "All cities"));
  };

  const changeCity = (name) => {
    setCity(name);
    setCoordinates(null);
  };

  const exploreEvents = () => {
    document.getElementById("events")?.scrollIntoView({ behavior: "smooth" });
  };

  const toggleSaved = async (eventId) => {
    const alreadySaved = saved.includes(eventId);
    const next = alreadySaved ? saved.filter((id) => id !== eventId) : [...saved, eventId];
    setSaved(next);
    localStorage.setItem("eventsphere-saved", JSON.stringify(next));
    if (user) {
      try {
        if (alreadySaved) await removeSavedEvent(user.id, eventId);
        else await addSavedEvent(user.id, eventId);
      } catch (error) { setNotice(errorMessage(error)); }
    } else {
      setNotice("Saved on this device. Log in to sync your saved events.");
    }
  };

  const locate = () => {
    if (!navigator.geolocation) return setNotice("Location is not supported by this browser.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition((position) => {
      setCoordinates({ lat: position.coords.latitude, lng: position.coords.longitude });
      setRegion("All regions");
      setCity("All cities");
      setLocating(false);
      setNotice("Showing events within your selected radius.");
    }, () => {
      setLocating(false);
      setNotice("We could not access your location. You can still search by city.");
    }, { enableHighAccuracy: false, timeout: 10000 });
  };

  return (
    <>
      <section className="home-hero page-shell">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-icon"><Compass size={14} /></span> YOUR CITY. YOUR PEOPLE.</div>
          <h1>Good things happen when we <span className="hero-highlight">show up.<svg viewBox="0 0 280 18" preserveAspectRatio="none" aria-hidden="true"><path d="M3 13C74 2 178 2 276 8" /></svg></span></h1>
          <p className="hero-description">Discover local happenings, meet your kind of people, and make a little more room for real life.</p>
          <button className="button button-dark hero-explore" onClick={exploreEvents}>Explore events <ArrowRight size={17} /></button>
        </div>
        <div className="hero-visual">
          <div className="hero-image-main"><img src="/images/night-market.jpg" alt="A crowd celebrating together at a live event" /><div className="hero-image-label"><span>THIS WEEKEND</span><strong>24 reasons to get out</strong></div></div>
          <div className="hero-image-small"><img src="/images/pottery-workshop-v2.jpg" alt="Hands shaping clay at a pottery workshop" /><span>Make something. Meet someone.</span></div>
          <span className="hero-doodle" aria-hidden="true">✳</span>
        </div>
      </section>

      <section className="community-strip">
        <div className="page-shell community-strip-inner">
          <div><strong>{communityStats.ready ? communityStats.events : "—"}</strong><span>{pluralize(communityStats.events, "curated local event", "curated local events")}</span></div>
          <div><strong>{communityStats.ready ? communityStats.tickets : "—"}</strong><span>{pluralize(communityStats.tickets, "ticket booked", "tickets booked")}</span></div>
          <div><strong>{communityStats.ready ? communityStats.hosts : "—"}</strong><span>{pluralize(communityStats.hosts, "independent host", "independent hosts")}</span></div>
          <div className="community-promise"><HeartHandshake size={27} /><span>Built for community.<br /><strong>Powered by local.</strong></span></div>
        </div>
      </section>

      <section className="discovery-section page-shell" id="events">
        <div className="section-heading">
          <div><span className="section-kicker">FIND YOUR NEXT THING</span><h2>Happening around you</h2><p>From low-key hangs to can’t-miss nights, there’s something with your name on it.</p></div>
          <button className="button button-outline map-toggle" onClick={() => setMapView((value) => !value)}>{mapView ? <SlidersHorizontal size={17} /> : <Map size={17} />}{mapView ? "Show list" : "Show map"}</button>
        </div>
        <div className="category-scroller" aria-label="Event categories">
          {categories.map(({ name, icon: Icon }) => <button key={name} className={category === name ? "active" : ""} onClick={() => selectCategory(name)}><Icon size={17} />{name}</button>)}
        </div>
        <div className="filter-bar">
          <div className="filter-group">
            <label><Globe size={15} /><select value={region} onChange={(event) => changeRegion(event.target.value)} aria-label="Region"><option>All regions</option>{phRegions.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}</select><ChevronDown size={14} /></label>
            <label><MapPin size={15} /><select value={city} disabled={region === "All regions"} onChange={(event) => changeCity(event.target.value)} aria-label="City"><option>All cities</option>{cityOptions.map((name) => <option key={name}>{name}</option>)}</select><ChevronDown size={14} /></label>
            <label><CalendarDays size={15} /><select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}><option value="all">Any date</option><option value="today">Today</option><option value="week">Next 7 days</option><option value="month">Next 30 days</option></select><ChevronDown size={14} /></label>
            <button className={`location-filter ${coordinates ? "active" : ""}`} onClick={locate} disabled={locating}><Compass size={15} />{locating ? "Locating…" : coordinates ? `Within ${radius} km` : "Use my location"}</button>
          </div>
          <span className="results-count">{filteredEvents.length} event{filteredEvents.length === 1 ? "" : "s"} found</span>
        </div>
        {coordinates && <div className="radius-filter"><label htmlFor="radius">Distance radius</label><input id="radius" type="range" min="5" max="100" step="5" value={radius} onChange={(event) => setRadius(Number(event.target.value))} /><strong>{radius} km</strong></div>}
        {notice && <div className="notice notice-info">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
        {loadError && <div className="notice notice-error">{loadError}</div>}
        {loadingEvents ? <Loading label="Finding good things near you…" /> : filteredEvents.length === 0 ? (
          <EmptyState title="No events match just yet" description="Try a different region, category, date, or city. Good things are worth the search." action={<button className="button button-outline" onClick={() => { selectCategory("All events"); setRegion("All regions"); setCity("All cities"); setDateFilter("all"); setCoordinates(null); }}>Clear all filters</button>} />
        ) : mapView ? (
          <div className="discovery-map-layout">
            <div className="map-event-list">{filteredEvents.map((event) => <EventCard key={event.id} event={event} compact saved={saved.includes(event.id)} onSave={toggleSaved} />)}</div>
            <EventMap events={filteredEvents} onSelect={(id) => document.getElementById(`map-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="discovery-map" />
          </div>
        ) : (
          <div className="event-grid">{filteredEvents.map((event) => <div id={`map-${event.id}`} key={event.id}><EventCard event={event} saved={saved.includes(event.id)} onSave={toggleSaved} /></div>)}</div>
        )}
        {!loading && filteredEvents.length > 0 && <div className="discovery-bottom"><span>That’s all for now. New good things are added every week.</span><button className="text-button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>Back to top ↑</button></div>}
      </section>

      <section className="how-section" id="how-it-works">
        <div className="page-shell">
          <div className="center-heading"><span className="section-kicker">LESS PLANNING. MORE LIVING.</span><h2>From “we should” to “we went.”</h2><p>EventSphere makes it simple to get out and get together.</p></div>
          <div className="steps-grid">
            <div><span className="step-number">01</span><span className="step-icon"><Search size={24} /></span><h3>Find your thing</h3><p>Browse events picked for your neighborhood, your interests, and your kind of weekend.</p></div>
            <div><span className="step-number">02</span><span className="step-icon"><Ticket size={24} /></span><h3>Request your tickets</h3><p>Pay using the event organizer’s HitPay link. Your organizer verifies payment before your digital tickets appear in your wallet.</p></div>
            <div><span className="step-number">03</span><span className="step-icon"><UsersRound size={24} /></span><h3>Show up, connect</h3><p>Scan your QR at the door, meet your people, and take home a story worth telling.</p></div>
          </div>
        </div>
      </section>

      <section className="organizer-cta page-shell">
        <div className="cta-art"><img src="/images/community.jpg" alt="Neighbors gathering at a community event" /><span className="cta-spark">✳</span></div>
        <div className="cta-copy"><span className="section-kicker">FOR THE ONES WHO MAKE IT HAPPEN</span><h2>Have a good idea?<br />Give it a place to happen.</h2><p>Create your event, collect payments through HitPay links, welcome guests, and see your community grow — all from one simple studio.</p><div className="cta-checks"><span><Check size={15} /> Organizer-verified HitPay payments</span><span><Check size={15} /> Live sales & attendee insights</span><span><Check size={15} /> QR-powered check-in</span></div><Link to={isAuthenticated ? "/organizer/events/new" : "/register?role=organizer"} className="button button-lime">Start hosting <ArrowUpRight size={17} /></Link></div>
      </section>
      <div className="trust-bar page-shell"><span><ShieldCheck size={18} /> HitPay link payments, verified by hosts</span><span><Ticket size={18} /> Unique QR tickets after confirmation</span><span><MapPin size={18} /> Made for local communities</span></div>
    </>
  );
}
