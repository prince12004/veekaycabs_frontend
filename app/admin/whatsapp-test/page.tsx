"use client";

import { useState } from "react";
import { Send, CheckCircle2, XCircle, Loader2, MessageSquare, Phone, Copy, Check, AlertTriangle } from "lucide-react";
import { adminApi } from "@/lib/api";
import { cn } from "@/lib/utils";

type Template = { name: string; label: string; params: string[]; defaults: string[]; body?: string; isNew?: boolean; envVar?: string };

// Text of the payment-reminder template — create it in AiSensy exactly like this.
// Sent by Loss Management (Recovery Queue) 3, 7 and 15 days after a loss is recorded.
const PAYMENT_REMINDER_BODY = `Hello {{1}},

This is a reminder from Veekay Cabs. An amount of Rs. {{2}} is pending towards {{3}}. Booking reference: {{4}}.

Please clear it at the earliest. Reply to this message if you need the payment link or have any questions.

Thank you,
Veekay Cabs`;

// Sent to the team member who made a booking, as a copy of a customer reminder.
const STAFF_FOLLOWUP_BODY = `Hello {{1}},

Payment follow-up needed: {{2}} ({{3}}) has Rs. {{4}} pending towards {{5}}. Booking reference: {{6}}.

Please follow up with the customer and update the record once it is collected.

Thank you,
Veekay Cabs`;

const TEMPLATES: Template[] = [
  {
    name: "vk_booking_confirmed",
    label: "Booking Confirmed (User)",
    params: ["Customer Name", "Booking ID", "Car Name", "Pickup Date", "Return Date", "Location", "Total Amount", "Amount Paid"],
    defaults: ["Rahul Kumar", "VK123456", "Maruti Swift", "1 Jul 2026, 10:00 AM", "3 Jul 2026, 10:00 AM", "Indore, MP", "Rs. 3500", "Rs. 1000"],
  },
  {
    name: "vk_admin_new_booking",
    label: "New Booking Alert (Admin)",
    params: ["Booking ID", "Customer Name", "Mobile", "Car", "Pickup", "Return", "Delivery Type", "Amount"],
    defaults: ["VK123456", "Rahul Kumar", "9999999999", "Maruti Swift", "1 Jul 2026", "3 Jul 2026", "Office Pickup", "Rs. 3500"],
  },
  {
    name: "car_docs_with_file",
    label: "Car Docs to Customer",
    params: ["Customer Name", "Booking ID", "Car Name", "Reg No"],
    defaults: ["Rahul Kumar", "VK123456", "Maruti Swift", "MP09AB1234"],
  },
  {
    name: "vk_booking_cancelled",
    label: "Booking Cancelled",
    params: ["Customer Name", "Booking ID", "Car Name"],
    defaults: ["Rahul Kumar", "VK123456", "Maruti Swift"],
  },
  {
    name: "vk_pickup_reminder",
    label: "Pickup Reminder",
    params: ["Customer Name", "Booking ID", "Car Name", "Pickup Time", "Location"],
    defaults: ["Rahul Kumar", "VK123456", "Maruti Swift", "1 Jul 2026, 10:00 AM", "Indore, MP"],
  },
  {
    name: "car_docs_with_file",
    label: "Car Document File (PDF)",
    params: ["Customer Name", "Booking ID", "Car Name", "Reg No", "Document Name"],
    defaults: ["Rahul Kumar", "VK123456", "Maruti Swift", "MP09AB1234", "RC Book"],
  },
  {
    name: "vk_payment_reminder",
    label: "Payment Reminder (Loss Management)",
    params: ["Customer Name", "Amount Due (number only)", "Reason", "Booking ID"],
    defaults: ["Rahul Kumar", "35,000", "pending dues", "VK123456"],
    body: PAYMENT_REMINDER_BODY,
    isNew: true,
    envVar: "AISENSY_LOSS_REMINDER_CAMPAIGN",
  },
  {
    name: "vk_staff_payment_followup",
    label: "Payment Follow-up to Booked By (Loss Management)",
    params: ["Team Member", "Customer Name", "Customer Mobile", "Amount Due (number only)", "Reason", "Booking ID"],
    defaults: ["Akki Chauhan", "Rahul Kumar", "9999999999", "35,000", "pending dues", "VK123456"],
    body: STAFF_FOLLOWUP_BODY,
    isNew: true,
    envVar: "AISENSY_LOSS_STAFF_REMINDER_CAMPAIGN",
  },
];

const CAMPAIGN_COUNT = new Set(TEMPLATES.map((t) => t.name)).size;

type ResultType = { success: boolean; message: string } | null;

export default function WhatsAppTestPage() {
  const [mobile, setMobile] = useState("");
  const [mode, setMode] = useState<"template" | "text">("template");
  const [selectedTemplate, setSelectedTemplate] = useState(TEMPLATES[0]);
  const [params, setParams] = useState<string[]>(TEMPLATES[0].defaults);
  const [textMsg, setTextMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<ResultType>(null);
  const [copiedName, setCopiedName] = useState<string | null>(null);

  const copyBody = (t: Template) => {
    if (!t.body) return;
    navigator.clipboard.writeText(t.body).then(() => {
      setCopiedName(t.name);
      setTimeout(() => setCopiedName(null), 2000);
    });
  };

  const handleTemplateChange = (name: string) => {
    const t = TEMPLATES.find(t => t.name === name)!;
    setSelectedTemplate(t);
    setParams([...t.defaults]);
    setResult(null);
  };

  const handleSend = async () => {
    if (!mobile || mobile.replace(/\D/g, "").length < 10) {
      setResult({ success: false, message: "Enter a valid 10-digit mobile number" });
      return;
    }
    setSending(true);
    setResult(null);
    try {
      const payload: Record<string, unknown> = { mobile };
      if (mode === "template") {
        payload.campaignName = selectedTemplate.name;
        payload.templateParams = params;
      } else {
        payload.message = textMsg;
      }
      const res = await adminApi.post("/api/admin/whatsapp/test", payload);
      setResult({ success: true, message: res.data.message || "Message sent!" });
    } catch (err: any) {
      setResult({ success: false, message: err?.response?.data?.message || "Failed to send. Check server logs." });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-6 space-y-5 min-h-full">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-[#0F0F1A] font-syne">WhatsApp Test</h1>
        <p className="text-[#9090A8] text-sm mt-0.5">Send a test message to any number to verify AiSensy is working</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left — Config */}
        <div className="space-y-4">
          {/* Mobile */}
          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <label className="block text-xs font-semibold text-[#4A4A6A] mb-2">Recipient Mobile Number</label>
            <div className="flex items-center gap-2 px-4 py-3 border border-[#E4E5EF] rounded-xl bg-[#F8F9FC] focus-within:border-[#E8540A] transition-colors">
              <Phone size={14} className="text-[#9090A8]" />
              <span className="text-sm font-semibold text-[#0F0F1A]">+91</span>
              <div className="w-px h-4 bg-[#E4E5EF]" />
              <input
                type="tel"
                maxLength={10}
                placeholder="Enter 10-digit number"
                value={mobile}
                onChange={e => setMobile(e.target.value.replace(/\D/g, ""))}
                className="flex-1 bg-transparent text-sm text-[#0F0F1A] placeholder:text-[#9090A8] outline-none"
              />
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <label className="block text-xs font-semibold text-[#4A4A6A] mb-3">Message Type</label>
            <div className="flex rounded-xl border border-[#E4E5EF] overflow-hidden">
              {(["template", "text"] as const).map(m => (
                <button key={m} onClick={() => { setMode(m); setResult(null); }}
                  className={cn("flex-1 py-2.5 text-sm font-semibold transition-colors capitalize",
                    mode === m ? "bg-[#E8540A] text-white" : "text-[#4A4A6A] hover:bg-[#F8F9FC]")}>
                  {m === "template" ? "Template Message" : "Plain Text"}
                </button>
              ))}
            </div>
          </div>

          {/* Template selector */}
          {mode === "template" && (
            <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A6A] mb-2">Select Template</label>
                <select
                  value={selectedTemplate.name}
                  onChange={e => handleTemplateChange(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#E4E5EF] rounded-xl text-sm bg-[#F8F9FC] focus:outline-none focus:border-[#E8540A]"
                >
                  {TEMPLATES.map(t => (
                    <option key={t.name} value={t.name}>{t.label}</option>
                  ))}
                </select>
                <p className="text-[10px] text-[#9090A8] mt-1">Campaign: <code className="bg-[#F8F9FC] px-1 rounded">{selectedTemplate.name}</code></p>
              </div>

              {/* Params */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#4A4A6A]">Template Parameters</label>
                {selectedTemplate.params.map((label, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-[#9090A8] w-16 shrink-0">{`{{${i + 1}}}`}</span>
                    <input
                      placeholder={label}
                      value={params[i] || ""}
                      onChange={e => {
                        const next = [...params];
                        next[i] = e.target.value;
                        setParams(next);
                      }}
                      className="flex-1 px-3 py-2 border border-[#E4E5EF] rounded-xl text-sm bg-[#F8F9FC] focus:outline-none focus:border-[#E8540A]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Text message */}
          {mode === "text" && (
            <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
              <label className="block text-xs font-semibold text-[#4A4A6A] mb-2">Message Text</label>
              <textarea
                rows={5}
                placeholder="Type your message here..."
                value={textMsg}
                onChange={e => setTextMsg(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#E4E5EF] rounded-xl text-sm bg-[#F8F9FC] focus:outline-none focus:border-[#E8540A] resize-none"
              />
            </div>
          )}

          {/* Send button */}
          <button
            onClick={handleSend}
            disabled={sending || !mobile}
            className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#E8540A] text-white rounded-xl font-bold text-sm hover:bg-[#c94508] disabled:opacity-50 transition-colors"
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            {sending ? "Sending..." : "Send Test Message"}
          </button>

          {/* Result */}
          {result && (
            <div className={cn("flex items-start gap-3 p-4 rounded-xl border",
              result.success
                ? "bg-[#D1FAE5] border-[#10B981]/30 text-[#065F46]"
                : "bg-[#FEE2E2] border-[#EF4444]/30 text-[#991B1B]")}>
              {result.success ? <CheckCircle2 size={18} className="shrink-0 mt-0.5" /> : <XCircle size={18} className="shrink-0 mt-0.5" />}
              <div>
                <p className="font-semibold text-sm">{result.success ? "Success!" : "Failed"}</p>
                <p className="text-xs mt-0.5">{result.message}</p>
                {!result.success && (
                  <p className="text-xs mt-2 opacity-70">
                    Create campaigns in AiSensy (NeoDove) with the exact same name as the template, then try again.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right — Instructions */}
        <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 h-fit">
          <div className="flex items-center gap-2 mb-4">
            <MessageSquare size={16} className="text-[#E8540A]" />
            <h3 className="font-bold text-sm text-[#0F0F1A]">Fix "Campaign does not exist" error</h3>
          </div>
          <ol className="space-y-3 text-sm text-[#4A4A6A]">
            <li className="flex gap-2">
              <span className="w-5 h-5 rounded-full bg-[#E8540A] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
              <span>Open AiSensy (NeoDove) → <strong>Contacts & Campaigns</strong> → <strong>Campaigns</strong> tab</span>
            </li>
            <li className="flex gap-2">
              <span className="w-5 h-5 rounded-full bg-[#E8540A] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
              <span>Click <strong>+ New Campaign</strong></span>
            </li>
            <li className="flex gap-2">
              <span className="w-5 h-5 rounded-full bg-[#E8540A] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
              <span>Copy-paste the <strong>exact campaign name</strong> from the list below (character-perfect match required)</span>
            </li>
            <li className="flex gap-2">
              <span className="w-5 h-5 rounded-full bg-[#E8540A] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">4</span>
              <span>Select the matching <strong>template</strong> and set type to <strong>Ongoing</strong></span>
            </li>
          </ol>
          <div className="mt-3 space-y-1.5">
            {TEMPLATES.map(t => (
              <div key={t.name} className="flex items-center justify-between bg-[#F8F9FC] rounded-lg px-3 py-2">
                <code className="text-xs font-bold text-[#E8540A]">{t.name}</code>
                <span className="text-[10px] text-[#9090A8]">
                  {t.isNew && <span className="mr-1.5 px-1.5 py-0.5 rounded bg-[#E8540A] text-white font-bold">NEW</span>}
                  {t.label}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 bg-[#FEF3C7] rounded-xl p-3">
            <p className="flex items-center gap-1.5 text-xs text-[#92400E] font-semibold">
              <AlertTriangle size={14} aria-hidden="true" /> Set type to <strong>Ongoing</strong> — not one-time
            </p>
            <p className="text-xs text-[#92400E] mt-1">Create one campaign per template ({CAMPAIGN_COUNT} total)</p>
          </div>

          {TEMPLATES.filter((t) => t.body).map((t) => (
            <div key={t.name} className="mt-4 border border-[#E4E5EF] rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0F0F1A]">New template to create: <code className="text-[#E8540A]">{t.name}</code></p>
                <button onClick={() => copyBody(t)} className="flex items-center gap-1 text-xs font-semibold text-[#7C3AED]">
                  {copiedName === t.name ? <Check size={12} /> : <Copy size={12} />} {copiedName === t.name ? "Copied" : "Copy text"}
                </button>
              </div>
              <p className="text-[10px] text-[#9090A8]">
                In AiSensy create a <strong>Utility</strong> template with this text and {t.params.length} variables, get it approved, then create the campaign above using it.
              </p>
              <pre className="text-xs text-[#4A4A6A] bg-[#F8F9FC] rounded-lg p-3 whitespace-pre-wrap font-sans">{t.body}</pre>
              <p className="text-[10px] text-[#9090A8]">
                After the campaign works here, set <code className="bg-[#F8F9FC] px-1 rounded">{t.envVar}={t.name}</code> on the server and restart it. Reminders then go out automatically.
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
