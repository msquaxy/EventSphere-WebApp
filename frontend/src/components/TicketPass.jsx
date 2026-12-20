import { useEffect, useState } from "react";
import { CalendarDays, Download, MapPin, QrCode, XCircle } from "lucide-react";
import QRCode from "qrcode";
import { formatDate, formatTime, ticketWalletState, walletStates } from "../lib/format.js";

export default function TicketPass({ ticket, event, showQr = true }) {
  const [qr, setQr] = useState("");
  const state = ticketWalletState(ticket, event);
  const active = state === "ready";

  useEffect(() => {
    if (!showQr) { setQr(""); return undefined; }
    QRCode.toDataURL(ticket.code, { width: 360, margin: 2, color: { dark: "#173f35", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
    return undefined;
  }, [ticket.code, showQr]);

  const download = () => {
    if (!qr) return;
    const link = document.createElement("a");
    link.href = qr;
    link.download = `EventSphere-${ticket.code}.png`;
    link.click();
  };

  return (
    <div className="ticket-pass">
      <div className="ticket-main">
        <div className="ticket-kicker"><span className="live-dot" /> EventSphere digital pass</div>
        <h3>{event?.title || "Your event ticket"}</h3>
        <p><CalendarDays size={15} /> {event ? `${formatDate(event.startAt)} · ${formatTime(event.startAt)}` : "See event details"}</p>
        <p><MapPin size={15} /> {event ? `${event.venueName}, ${event.city}` : "EventSphere"}</p>
        <div className="ticket-code"><QrCode size={15} /> {ticket.code}</div>
        <span className={`status-pill ${walletStates[state].pill}`}>{walletStates[state].label}</span>
      </div>
      <div className="ticket-stub">
        {active && showQr ? (
          <>
            {qr ? <img src={qr} alt={`QR code for ticket ${ticket.code}`} /> : <QrCode size={90} />}
            <button className="text-button" onClick={download}><Download size={14} /> Save QR</button>
          </>
        ) : (
          <>
            <span className="ticket-qr-closed"><XCircle size={48} /></span>
            <p>{state === "checked_in" ? "QR removed after check-in" : "This pass is no longer usable"}</p>
          </>
        )}
      </div>
    </div>
  );
}
