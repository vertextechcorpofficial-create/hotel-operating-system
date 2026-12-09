"use client";

import { useState } from "react";
import { Mail, Phone, MapPin, ChevronDown } from "lucide-react";

type PolicyTabId = "checkin" | "transfers" | "cancellation" | "parking";

const POLICY_TABS: Array<{
  id: PolicyTabId;
  label: string;
  items: Array<{ title: string; detail: string }>;
}> = [
  {
    id: "checkin",
    label: "Check-in / Out",
    items: [
      { title: "Standard Check-in", detail: "2:00 PM (early check-in subject to room availability)" },
      { title: "Standard Check-out", detail: "12:00 PM (late check-out until 3:00 PM upon request)" },
      { title: "Required at Front Desk", detail: "Valid government-issued ID or passport for registered guests" },
    ],
  },
  {
    id: "transfers",
    label: "NAIA Transfers",
    items: [
      { title: "NAIA Terminals 1–4", detail: "15–35 min via Skyway (6.2 km); private sedans & vans from ₱1,500" },
      { title: "24/7 Dispatch", detail: "Flight-tracked pickups coordinated by our Transport Concierge" },
    ],
  },
  {
    id: "cancellation",
    label: "Cancellation",
    items: [
      { title: "Standard Reservations", detail: "Free modification or cancellation up to 48 hours before arrival" },
      { title: "Group & Event Blocks", detail: "Cutoff dates & deposit terms follow your signed group contract" },
    ],
  },
  {
    id: "parking",
    label: "Parking & Stay Rules",
    items: [
      { title: "Guest Parking", detail: "Complimentary overnight basement parking for in-house guests" },
      { title: "Smoke-Free Property", detail: "All rooms and indoor areas are 100% non-smoking" },
      { title: "Children & Extra Beds", detail: "Children under 12 stay free using existing bedding" },
    ],
  },
];

const FAQS = [
  {
    q: "How do I request an airport pickup from NAIA?",
    a: "Include your flight number and arrival time in your booking's Special Requests or submit an inquiry above — our Transport Concierge will confirm your driver.",
  },
  {
    q: "Do room rates include taxes and pool/Wi-Fi access?",
    a: "Yes. Every published nightly rate includes high-speed Wi-Fi, Skyline Infinity Pool access, and applicable taxes & fees.",
  },
  {
    q: "Can we book multiple rooms for a corporate retreat or wedding?",
    a: "Yes — select multiple rooms in our catalog or send your dates and room count above for dedicated Group Block rates.",
  },
];

export function ContactView() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [activePolicy, setActivePolicy] = useState<PolicyTabId>("checkin");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || !email.includes("@") || !message.trim()) {
      setError("Please enter your name, a valid email address, and your inquiry.");
      return;
    }
    setSubmitted(true);
    setName("");
    setEmail("");
    setMessage("");
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-20 text-[#1C1A17]">
      {/* Header aligned to LocationView style */}
      <div className="mb-12 pb-6 border-b border-[#D4AF37]/25">
        <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#B8891E] block mb-1.5">
          Manila Bayfront Concierge
        </span>
        <h1 className="text-3xl sm:text-4xl font-serif text-[#1C1A17]">
          Inquiries &amp; <span className="italic font-normal text-[#1C1A17]/75">Connectivity</span>
        </h1>
      </div>

      {/* Manila Bayfront Map Embed */}
      <div className="w-full aspect-[4/3] bg-[#FAF8F5] rounded-2xl overflow-hidden mb-12 border border-[#D4AF37]/25 shadow-sm">
        <iframe
          title="Manila Bayfront Hotel Map"
          src="https://www.openstreetmap.org/export/embed.html?bbox=120.970%2C14.525%2C120.995%2C14.545&layer=mapnik&marker=14.5350,120.9802"
          width="100%"
          height="100%"
          style={{ border: 0 }}
          loading="lazy"
        />
      </div>

      {/* Contact Form Section */}
      <div className="bg-[#FAF8F5] p-8 rounded-2xl border border-[#D4AF37]/25 mb-12">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              aria-label="Full Name"
              placeholder="Full Name"
              value={name}
              onChange={(e) => { setName(e.target.value); setSubmitted(false); }}
              className="w-full rounded-xl border border-[#D4AF37]/25 p-3 text-sm focus:outline-[#C59B27] bg-white"
            />
            <input
              type="email"
              aria-label="Email Address"
              placeholder="Electronic Mail"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setSubmitted(false); }}
              className="w-full rounded-xl border border-[#D4AF37]/25 p-3 text-sm focus:outline-[#C59B27] bg-white"
            />
          </div>
          <textarea
            aria-label="Your Request or Inquiry"
            placeholder="Your Request / Inbound Details"
            rows={5}
            value={message}
            onChange={(e) => { setMessage(e.target.value); setSubmitted(false); }}
            className="w-full rounded-xl border border-[#D4AF37]/25 p-3 text-sm focus:outline-[#C59B27] bg-white"
          />
          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
          {submitted && (
            <p className="text-xs text-emerald-700 font-medium">
              Thank you for your inquiry. Our concierge team will respond shortly.
            </p>
          )}
          <button
            type="submit"
            className="flex items-center gap-2 rounded-xl bg-[#1C1A17] text-white border border-[#D4AF37]/40 px-8 py-3 text-[11px] uppercase tracking-[0.16em] font-bold hover:bg-[#C59B27] transition-colors cursor-pointer"
          >
            Submit
          </button>
        </form>
      </div>

      {/* Contact Details */}
      <div className="bg-zinc-50 p-6 rounded-xl border border-zinc-200 space-y-4 mb-12">
        <h2 className="text-lg font-serif text-zinc-950">Guest Relations &amp; Concierge</h2>
        <div className="space-y-4 pt-4 border-t border-zinc-200">
          <div className="flex items-center gap-3">
            <MapPin size={16} className="text-zinc-600" />
            <p className="text-xs text-zinc-700 font-normal">Bayfront District, Pasay City, Metro Manila, Philippines</p>
          </div>
          <div className="flex items-center gap-3">
            <Mail size={16} className="text-zinc-600" />
            <p className="text-xs text-zinc-700 font-normal">concierge@brand.com</p>
          </div>
          <div className="flex items-center gap-3">
            <Phone size={16} className="text-zinc-600" />
            <p className="text-xs text-zinc-700 font-normal">+63 (02) 8555-0123 (24/7 Front Desk)</p>
          </div>
        </div>
      </div>

      {/* Tabbed Hotel Policies */}
      <div className="border border-zinc-200 bg-white rounded-xl p-6 mb-12">
        <h2 className="text-xl font-serif text-zinc-950 mb-4">Hotel Policies</h2>
        <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-4 mb-4">
          {POLICY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePolicy(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm border transition-colors cursor-pointer ${
                activePolicy === tab.id
                  ? "bg-zinc-950 text-white border-zinc-950"
                  : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="divide-y divide-zinc-100">
          {(POLICY_TABS.find((t) => t.id === activePolicy)?.items ?? []).map((row) => (
            <div key={row.title} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-xs font-bold text-zinc-900">{row.title}</span>
              <span className="text-xs text-zinc-600">{row.detail}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Expandable FAQ */}
      <div className="border border-zinc-200 bg-white rounded-xl p-6">
        <h2 className="text-xl font-serif text-zinc-950 mb-4">Frequently Asked Questions</h2>
        <div className="divide-y divide-zinc-100">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-3">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-zinc-900 cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={15}
                    className={`text-zinc-600 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen && (
                  <p className="text-xs text-zinc-600 leading-relaxed mt-2 pr-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}