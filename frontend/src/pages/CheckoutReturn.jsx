import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Clock3, HandCoins, LoaderCircle, QrCode, ShieldCheck, Ticket, XCircle } from "lucide-react";
import { getEvent, getTicketsForOrder, subscribeOrder } from "../services/firestore.js";
import { completeDemoOrder } from "../services/functions.js";
import { errorMessage, formatDate, formatMoney } from "../lib/format.js";
import Loading from "../components/Loading.jsx";
import Modal from "../components/Modal.jsx";
import TicketPass from "../components/TicketPass.jsx";

const returnToTicketsSeconds = 10;

export default function CheckoutReturn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const orderId = params.get("orderId");
  const isDemo = params.get("demo") === "1";
  const [order, setOrder] = useState(null);
  const [event, setEvent] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(returnToTicketsSeconds);
  const startedDemo = useRef(false);
  const returnedToTickets = useRef(false);

  useEffect(() => {
    if (!orderId) { setLoading(false); setError("No booking reference was provided."); return undefined; }
    return subscribeOrder(orderId, setOrder, (err) => { setError(errorMessage(err)); setLoading(false); });
  }, [orderId]);

  useEffect(() => {
    if (!order) { if (!loading) setLoading(false); return; }
    setLoading(false);
    getEvent(order.eventId).then(setEvent).catch((err) => setError(errorMessage(err)));
    if (order.status === "paid") getTicketsForOrder(order.id, order.attendeeId).then(setTickets).catch((err) => setError(errorMessage(err)));
    if (isDemo && order.status === "pending" && !startedDemo.current) {
      startedDemo.current = true;
      completeDemoOrder(order.id).catch((err) => setError(errorMessage(err)));
    }
  }, [order, isDemo, loading]);

  useEffect(() => {
    if (order?.status !== "paid") return undefined;
    const timer = setInterval(() => setSecondsLeft((seconds) => (seconds > 0 ? seconds - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [order?.status]);

  useEffect(() => {
    if (order?.status !== "paid" || secondsLeft > 0 || returnedToTickets.current) return;
    returnedToTickets.current = true;
    navigate(event ? `/events/${event.id}` : "/");
  }, [event, navigate, order?.status, secondsLeft]);

  if (loading || (order && order.status === "pending")) return <div className="checkout-return page-shell"><div className="payment-waiting"><span className="payment-orbit"><LoaderCircle className="spin" size={34} /></span><span className="section-kicker">{isDemo ? "DEMO CHECKOUT" : "CONFIRMING PAYMENT"}</span><h1>{isDemo ? "Completing your demo booking…" : "Hang tight. We’re confirming your payment."}</h1><p>{isDemo ? "This is an emulator-only payment. No money will be charged." : "HitPay usually confirms within a few seconds. Keep this page open and don’t pay again."}</p><div className="payment-reference"><Clock3 size={16} /> Booking reference: <strong>{order?.reference || orderId}</strong></div></div></div>;

  return (
    <div className="checkout-return page-shell">
      {error && <div className="notice notice-error">{error}</div>}
      {!order ? <div className="payment-waiting"><XCircle size={44} /><h1>We couldn’t find that booking.</h1><p>Check your ticket wallet or contact support if you were charged.</p><Link className="button button-dark" to="/dashboard">Open my ticket wallet</Link></div> : order.status === "pending_manual" && order.paymentProvider === "hitpay_manual" ? (
        <div className="payment-waiting manual-payment-waiting"><span className="payment-orbit"><Clock3 size={34} /></span><span className="section-kicker">PAYMENT NEEDS REVIEW</span><h1>Complete payment to request your tickets.</h1><p>Pay <strong>{formatMoney(order.totalCentavos)}</strong> using the HitPay link below.</p><a className="button button-dark" href={order.paymentLink} target="_blank" rel="noopener noreferrer">Open HitPay payment link <ArrowRight size={16} /></a><p>Tickets are not reserved until the organizer confirms payment. This page updates when they verify it. If the event sells out first, contact the organizer for assistance.</p><Link className="button button-outline" to="/dashboard">View booking history</Link></div>
      ) : order.status === "paid" ? (
        <div className="payment-success"><span className="success-mark"><CheckCircle2 size={38} /></span><span className="section-kicker">YOU’RE GOING!</span><h1>Your good time is booked.</h1><p>We’ve confirmed your {order.quantity} ticket{order.quantity === 1 ? "" : "s"} for <strong>{event?.title || "your event"}</strong>. Your QR passes are ready below.</p>{event && <div className="confirmed-event-card"><img src={event.coverImage} alt="" /><div><span>{event.category}</span><h3>{event.title}</h3><p>{formatDate(event.startAt)} · {event.venueName}, {event.city}</p></div><strong>{order.reference}</strong></div>}<div className="confirmed-tickets">{tickets.map((ticket) => <button key={ticket.id} onClick={() => setSelected(ticket)}><span><QrCode size={24} /></span><div><strong>{ticket.code}</strong><small>Tap to view digital pass</small></div><ArrowRight size={17} /></button>)}</div><div className="payment-success-actions"><Link className="button button-dark" to="/dashboard">Go to my ticket wallet <ArrowRight size={16} /></Link><Link className="button button-outline" to="/">Discover more events</Link></div><p className="payment-countdown"><Clock3 size={14} /> {secondsLeft > 0 ? `Returning to ticket selection in ${secondsLeft}s` : "Returning to ticket selection…"}</p><p className="payment-security"><ShieldCheck size={15} /> {order.paymentProvider === "hitpay_manual" ? "The organizer verified your HitPay payment manually." : isDemo ? "Demo booking completed without a real charge." : "Payment confirmed securely by HitPay."}</p></div>
      ) : order.status === "refund_required" ? (
        <div className="payment-waiting"><span className="payment-orbit"><HandCoins size={34} /></span><span className="section-kicker">REFUND BEING ARRANGED</span><h1>There wasn’t a seat left for you.</h1><p>Your <strong>{formatMoney(order.totalCentavos)}</strong> HitPay payment for <strong>{event?.title || "this event"}</strong> is marked for a refund. The organizer sends the money back through HitPay directly — tickets were never issued.</p><p>Questions? Reply to your booking email or contact the organizer.</p><div className="payment-success-actions"><Link className="button button-dark" to={event ? `/events/${event.id}` : "/"}>Find another event <ArrowRight size={16} /></Link><Link className="button button-outline" to="/dashboard">Open my ticket wallet</Link></div></div>
      ) : (
        <div className="payment-waiting"><XCircle size={44} /><h1>This booking is no longer active.</h1><p>The reservation expired or was cancelled. You can return to the event and choose new tickets.</p><Link className="button button-dark" to={event ? `/events/${event.id}` : "/"}>Back to the event</Link></div>
      )}
      {selected && event && <Modal title="Your digital ticket" onClose={() => setSelected(null)}><TicketPass ticket={selected} event={event} /></Modal>}
    </div>
  );
}
