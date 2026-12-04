import { useEffect, useState } from "react";
import { Check, LoaderCircle, LockKeyhole, Mail, MapPin, Phone, Save, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { errorMessage, initials, isHttpsUrl } from "../lib/format.js";
import { getOrganizerSocials, saveOrganizerSocials } from "../services/firestore.js";

const emptySocials = { instagram: "", facebook: "", tiktok: "", youtube: "", website: "" };
const socialFields = [
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourname" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/yourpage" },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@yourname" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourchannel" },
  { key: "website", label: "Website", placeholder: "https://yourwebsite.com" },
];

function getNameParts(user) {
  const [legacyFirstName = "", ...legacyLastName] = (user.fullName || "").trim().split(/\s+/);
  return {
    firstName: user.firstName || legacyFirstName,
    lastName: user.lastName || legacyLastName.join(" "),
  };
}

export default function Profile() {
  const { user, updateUser, resetPassword, isOrganizer, isAdmin } = useAuth();
  const [form, setForm] = useState({ ...getNameParts(user), city: user.city || "Manila", phone: user.phone || "" });
  const [socials, setSocials] = useState(emptySocials);
  const [saving, setSaving] = useState(false);
  const [savingSocials, setSavingSocials] = useState(false);
  const [loadingSocials, setLoadingSocials] = useState(isOrganizer);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isOrganizer) return undefined;
    let active = true;
    getOrganizerSocials(user.id).then((values) => {
      if (active && values) setSocials({ ...emptySocials, ...values });
    }).catch((err) => {
      if (active) setError(errorMessage(err, "Could not load your public links."));
    }).finally(() => {
      if (active) setLoadingSocials(false);
    });
    return () => { active = false; };
  }, [isOrganizer, user.id]);

  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const fullName = `${firstName} ${lastName}`.trim();
    try { await updateUser({ ...form, firstName, lastName, fullName, phone: form.phone.trim() }); setNotice("Your profile is up to date."); }
    catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  const submitSocials = async (event) => {
    event.preventDefault(); setSavingSocials(true); setError(""); setNotice("");
    const values = Object.fromEntries(Object.entries(socials).map(([key, value]) => [key, value.trim()]));
    if (Object.values(values).some((value) => value && !isHttpsUrl(value))) {
      setError("Enter full HTTPS links, such as https://instagram.com/yourname.");
      setSavingSocials(false);
      return;
    }
    try {
      await saveOrganizerSocials(user.id, values);
      setSocials(values);
      setNotice("Your public links have been saved.");
    } catch (err) {
      setError(errorMessage(err, "Could not save your public links."));
    } finally {
      setSavingSocials(false);
    }
  };

  const sendReset = async () => {
    setError(""); setNotice("");
    try { await resetPassword(user.email); setNotice("A password reset link is on its way to your inbox."); }
    catch (err) { setError(errorMessage(err)); }
  };

  return (
    <div className="profile-page page-shell">
      <div className="page-heading"><span className="section-kicker">YOUR ACCOUNT</span><h1>A little about you.</h1><p>Keep your details current so we can make every event easier.</p></div>
      <div className="profile-layout">
        <aside className="profile-summary"><span className="profile-avatar">{initials(user.fullName)}</span><h2>{user.fullName}</h2><p>{user.email}</p><span className="role-badge">{isAdmin ? "Administrator" : isOrganizer ? "Event organizer" : "Event explorer"}</span><div className="profile-security"><ShieldCheck size={18} /><span><strong>Your account is secure</strong><small>Protected by Firebase Authentication</small></span></div></aside>
        <section className="profile-form-card"><h2>Profile details</h2><p>This information helps organizers keep you informed about your bookings.</p>{error && <div className="notice notice-error">{error}</div>}{notice && <div className="notice notice-success">{notice}</div>}<form onSubmit={submit}><div className="form-row"><label>First name<div className="input-with-icon"><UserRound size={18} /><input autoComplete="given-name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} required /></div></label><label>Last name<div className="input-with-icon"><UserRound size={18} /><input autoComplete="family-name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} required /></div></label></div><label>Email address<div className="input-with-icon disabled"><Mail size={18} /><input value={user.email} disabled /><small>Managed by Firebase</small></div></label><div className="form-row"><label>City<div className="input-with-icon"><MapPin size={18} /><select value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })}>{["Manila", "Makati", "Quezon City", "Pasig", "Taguig", "Other"].map((city) => <option key={city}>{city}</option>)}</select></div></label><label>Phone number<div className="input-with-icon"><Phone size={18} /><input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="Optional" /></div></label></div><div className="profile-form-footer"><button className="button button-dark" disabled={saving}>{saving ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}{saving ? "Saving…" : "Save changes"}</button><span><Check size={14} /> Changes update across EventSphere.</span></div></form>{isOrganizer && <section className="organizer-social-section"><h3>Public social links</h3><p>These links appear on your event pages for attendees. Use a full HTTPS URL; leave unused fields blank.</p><form onSubmit={submitSocials}><div className="organizer-social-fields">{socialFields.map(({ key, label, placeholder }) => <label key={key}>{label}<input type="url" value={socials[key]} onChange={(event) => setSocials({ ...socials, [key]: event.target.value })} placeholder={placeholder} /></label>)}</div><div className="profile-form-footer"><button className="button button-dark" disabled={savingSocials || loadingSocials}>{savingSocials ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}{loadingSocials ? "Loading links…" : savingSocials ? "Saving…" : "Save public links"}</button></div></form></section>}<div className="password-section"><div><span><LockKeyhole size={20} /></span><div><strong>Password & security</strong><p>Send a secure reset link to {user.email}.</p></div></div><button className="button button-outline button-small" onClick={sendReset}>Reset password</button></div></section>
      </div>
    </div>
  );
}
