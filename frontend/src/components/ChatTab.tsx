"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Send,
  Sparkles,
  Home,
  ShieldAlert,
  Ban,
  MessageSquare,
  Check,
  X,
} from "lucide-react";
import { apiFetch, getToken, getWsBaseUrl, isWebSocketSupported } from "@/lib/api";
import { ChatMessage, ConversationItem, PropertyListing, UserSummary } from "@/lib/types";
import Avatar from "./Avatar";

export default function ChatTab({
  currentUser,
  initialConvId,
}: {
  currentUser: UserSummary;
  initialConvId?: number;
}) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(initialConvId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [starters, setStarters] = useState<string[]>([]);
  const [listings, setListings] = useState<PropertyListing[]>([]);
  const [text, setText] = useState("");
  const [showShareListing, setShowShareListing] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("Suspicious profile or fake listing");
  const [reportDetails, setReportDetails] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const wsRef = useRef<WebSocket | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const [convRes, starterRes, lstRes] = await Promise.all([
        apiFetch<{ conversations: ConversationItem[] }>("/api/chat/conversations"),
        apiFetch<{ starters: string[] }>("/api/chat/starters"),
        apiFetch<{ listings: PropertyListing[] }>("/api/listings"),
      ]);
      setConversations(convRes.conversations);
      setStarters(starterRes.starters);
      setListings(lstRes.listings);
      if (!activeConvId && convRes.conversations.length > 0) {
        setActiveConvId(convRes.conversations[0].id);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load chats");
    }
  }, [activeConvId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialConvId) setActiveConvId(initialConvId);
  }, [initialConvId]);

  const loadMessages = useCallback(async (convId: number) => {
    try {
      const res = await apiFetch<{ messages: ChatMessage[] }>(`/api/chat/conversations/${convId}/messages`);
      setMessages(res.messages);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load messages");
    }
  }, []);

  useEffect(() => {
    if (!activeConvId) return;
    loadMessages(activeConvId);

    const token = getToken();
    if (token && isWebSocketSupported()) {
      try {
        const ws = new WebSocket(`${getWsBaseUrl()}/api/chat/ws/${activeConvId}?token=${encodeURIComponent(token)}`);
        ws.onmessage = (event) => {
          try {
            const incoming: ChatMessage = JSON.parse(event.data);
            setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
          } catch {
            // ignore
          }
        };
        wsRef.current = ws;
        return () => {
          ws.close();
        };
      } catch {
        // fallback to polling below
      }
    }

    // Serverless-safe background polling (avoids failing wss:// connections on Vercel)
    const interval = setInterval(() => {
      loadMessages(activeConvId);
    }, 5000);
    return () => clearInterval(interval);
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const handleSend = async (contentToSend?: string, sharedListingId?: number) => {
    if (!activeConvId) return;
    const bodyText = (contentToSend ?? text).trim();
    if (!bodyText) return;
    if (contentToSend === undefined) setText("");
    setErrorMsg("");
    try {
      const created = await apiFetch<ChatMessage>(`/api/chat/conversations/${activeConvId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: bodyText, shared_listing_id: sharedListingId || null }),
      });
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConvId
            ? {
                ...c,
                last_message: {
                  content: created.content,
                  sender_id: created.sender_id,
                  created_at: created.created_at,
                },
              }
            : c
        )
      );
    } catch (err: unknown) {
      if (contentToSend === undefined) setText(bodyText);
      setErrorMsg(err instanceof Error ? err.message : "Could not send message");
    }
  };

  const handleBlock = async () => {
    if (!activeConv?.other_user) return;
    try {
      await apiFetch("/api/safety/block", {
        method: "POST",
        body: JSON.stringify({ target_user_id: activeConv.other_user.id }),
      });
      setFeedbackMsg(`Blocked ${activeConv.other_user.profile.name}. Conversation hidden.`);
      setActiveConvId(null);
      loadConversations();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Block failed");
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv?.other_user) return;
    try {
      await apiFetch("/api/safety/report", {
        method: "POST",
        body: JSON.stringify({
          target_user_id: activeConv.other_user.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setShowReportModal(false);
      setReportDetails("");
      setFeedbackMsg("Report submitted to Pune Safety Moderation Queue.");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Report submission failed");
    }
  };

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg("")}>Dismiss</button>
        </div>
      )}
      {feedbackMsg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4" /> {feedbackMsg}
          </span>
          <button onClick={() => setFeedbackMsg("")}>Dismiss</button>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-stone-200 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[560px]">
        {/* Left Thread List */}
        <div className="md:col-span-4 border-r border-stone-100 p-4 space-y-2">
          <h3 className="text-sm font-extrabold text-zinc-900 px-2 pb-2">
            Mutual Match Chats ({conversations.length})
          </h3>
          {conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">
              No active chats yet. Like profiles in Discover to unlock mutual-consent chat!
            </div>
          ) : (
            conversations.map((c) => {
              const active = c.id === activeConvId;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full p-3 rounded-2xl text-left flex items-center gap-3 transition ${
                    active ? "bg-[#FFF4F0] border border-[#F8D0C5]" : "hover:bg-stone-50"
                  }`}
                >
                  <Avatar
                    src={c.other_user?.profile.avatar_url || ""}
                    name={c.other_user?.profile.name || "User"}
                    className="w-11 h-11 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-zinc-900 truncate">
                      {c.other_user?.profile.name}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">
                      {c.last_message?.content || "Start your flatmate intro..."}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Chat Window */}
        <div className="md:col-span-8 flex flex-col">
          {activeConv && activeConv.other_user ? (
            <>
              {/* Header */}
              <div className="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={activeConv.other_user.profile.avatar_url}
                    name={activeConv.other_user.profile.name}
                    className="w-10 h-10 rounded-xl border border-stone-200"
                  />
                  <div>
                    <div className="text-sm font-extrabold text-zinc-900">
                      {activeConv.other_user.profile.name}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {activeConv.other_user.profile.organization} · Phone hidden for privacy
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowReportModal(true)}
                    className="p-2 rounded-xl border border-stone-200 text-zinc-600 hover:bg-amber-50 hover:text-amber-700"
                    title="Report user"
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleBlock}
                    className="p-2 rounded-xl border border-stone-200 text-zinc-600 hover:bg-rose-50 hover:text-rose-700"
                    title="Block user"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Conversation Starters */}
              <div className="px-4 py-2.5 border-b border-stone-100 bg-[#FFFDFB] flex items-center gap-2 overflow-x-auto">
                <span className="text-[11px] font-bold text-[#E85D3F] shrink-0 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Icebreakers:
                </span>
                {starters.map((s, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(s)}
                    className="shrink-0 px-3 py-1 rounded-full bg-white border border-stone-200 hover:border-[#E85D3F] text-[11px] font-medium text-zinc-700 transition"
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Messages */}
              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[360px]">
                {messages.map((m) => {
                  const mine = m.sender_id === currentUser.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                          mine
                            ? "bg-zinc-900 text-white rounded-br-sm"
                            : "bg-stone-100 text-zinc-900 rounded-bl-sm"
                        }`}
                      >
                        <p>{m.content}</p>
                        {m.created_at && (
                          <div className={`text-[10px] mt-1 ${mine ? "text-zinc-400 text-right" : "text-zinc-400"}`}>
                            {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        )}
                        {m.shared_listing && (
                          <div
                            className={`mt-2 p-2.5 rounded-xl text-xs border ${
                              mine
                                ? "bg-white/10 border-white/20 text-white"
                                : "bg-white border-stone-200 text-zinc-800"
                            }`}
                          >
                            <div className="font-bold flex items-center gap-1">
                              <Home className="w-3.5 h-3.5" /> {m.shared_listing.title}
                            </div>
                            <div className="opacity-80 mt-0.5">
                              {m.shared_listing.locality} · {m.shared_listing.bhk_type} · ₹
                              {m.shared_listing.rent_monthly.toLocaleString()}/mo
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {/* Composer */}
              <div className="p-3.5 border-t border-stone-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowShareListing(true)}
                  className="p-2.5 rounded-xl border border-stone-200 text-zinc-600 hover:bg-stone-50"
                  title="Share a flat listing in chat"
                >
                  <Home className="w-4 h-4" />
                </button>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Ask about move-in dates, visit slots, or house rules..."
                  className="flex-1 rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => handleSend()}
                  className="px-4 py-2.5 rounded-xl bg-[#E85D3F] text-white text-xs font-bold hover:bg-[#d24e31] flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-400">
              <MessageSquare className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-sm font-semibold text-zinc-600">Select a match to start chatting</p>
            </div>
          )}
        </div>
      </div>

      {/* Share Listing Modal */}
      {showShareListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <h3 className="text-base font-extrabold text-zinc-900">Share Listing in Chat</h3>
              <button onClick={() => setShowShareListing(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {listings.map((lst) => (
                <button
                  key={lst.id}
                  onClick={() => {
                    setShowShareListing(false);
                    handleSend(`Check out this flat in ${lst.locality} — ₹${lst.rent_monthly.toLocaleString()}/mo!`, lst.id);
                  }}
                  className="w-full p-3 rounded-2xl border border-stone-200 hover:border-[#E85D3F] text-left flex justify-between items-center"
                >
                  <div>
                    <div className="text-sm font-bold text-zinc-900">{lst.title}</div>
                    <div className="text-xs text-zinc-500">{lst.locality} · {lst.bhk_type}</div>
                  </div>
                  <span className="text-xs font-bold text-[#E85D3F]">Share</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleReport}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900">Report Profile</h3>
              <button type="button" onClick={() => setShowReportModal(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm bg-white"
              >
                <option>Suspicious profile or fake listing</option>
                <option>Asked for advance token money before visit</option>
                <option>Harassment or spam</option>
                <option>Broker impersonating a flatmate</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-600">Details</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe what happened..."
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700"
            >
              Submit Safety Report
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
