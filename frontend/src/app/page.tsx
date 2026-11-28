"use client";

import React, { useEffect, useState } from "react";
import {
  Flame,
  Home,
  Users,
  MessageCircle,
  FileCheck2,
  Building2,
  Sliders,
  LogOut,
  ShieldCheck,
  Cpu,
} from "lucide-react";
import { apiFetch, getRefreshToken, getToken, setToken } from "@/lib/api";
import { UserSummary } from "@/lib/types";
import AuthOnboardingModal from "@/components/AuthOnboardingModal";
import DiscoverTab from "@/components/DiscoverTab";
import RoomsTab from "@/components/RoomsTab";
import SquadsTab from "@/components/SquadsTab";
import ChatTab from "@/components/ChatTab";
import LivingTab from "@/components/LivingTab";
import CommunitiesTrustTab from "@/components/CommunitiesTrustTab";
import ArchitectureTab from "@/components/ArchitectureTab";
import Avatar from "@/components/Avatar";

type TabId = "discover" | "rooms" | "squads" | "chat" | "living" | "trust" | "arch";

export default function HomePage() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("discover");
  const [chatConvId, setChatConvId] = useState<number | undefined>(undefined);
  const [showQuiz, setShowQuiz] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const oauthErr = params?.get("error");
    const oauthCode = params?.get("code");
    const oauthState = params?.get("state");
    const oauthProvider =
      params?.get("oauth_provider") ||
      (typeof window !== "undefined" ? sessionStorage.getItem("flatmate_oauth_provider") : null);

    if (oauthErr) {
      sessionStorage.removeItem("flatmate_oauth_provider");
      window.history.replaceState({}, document.title, window.location.pathname);
      setAuthError(`OAuth sign-in was cancelled or denied (${oauthErr}).`);
      setBooting(false);
      return;
    }

    if (oauthCode && oauthState && oauthProvider) {
      sessionStorage.removeItem("flatmate_oauth_provider");
      window.history.replaceState({}, document.title, window.location.pathname);
      apiFetch<{ access_token: string; refresh_token: string; user: UserSummary }>(
        `/api/auth/oauth/${oauthProvider}/exchange`,
        {
          method: "POST",
          body: JSON.stringify({
            code: oauthCode,
            state: oauthState,
            redirect_uri: window.location.origin,
          }),
        }
      )
        .then((res) => {
          setToken(res.access_token, res.refresh_token);
          setUser(res.user);
          if (!res.user.profile.onboarding_completed) {
            setShowQuiz(true);
          }
        })
        .catch((err: unknown) => {
          setToken(null, null);
          setAuthError(
            err instanceof Error
              ? `OAuth exchange failed: ${err.message}. Ensure this domain (${window.location.origin}) is added to Authorized Redirect URIs.`
              : "OAuth sign-in failed."
          );
        })
        .finally(() => setBooting(false));
      return;
    }

    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    apiFetch<UserSummary>("/api/auth/me")
      .then((u) => {
        setUser(u);
        if (!u.profile.onboarding_completed) {
          setShowQuiz(true);
        }
      })
      .catch(() => setToken(null, null))
      .finally(() => setBooting(false));
  }, []);

  const handleAuthenticated = (u: UserSummary) => {
    setUser(u);
    if (!u.profile.onboarding_completed) {
      setShowQuiz(true);
    }
  };

  const handleLogout = async () => {
    const rt = getRefreshToken();
    if (rt) {
      try {
        await apiFetch("/api/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refresh_token: rt }),
        });
      } catch {
        // ignore logout cleanup errors
      }
    }
    setToken(null, null);
    setUser(null);
    setShowQuiz(false);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-zinc-500">
        Loading FlatMate Pune Pilot...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthOnboardingModal
        mode="auth"
        currentUser={null}
        initialError={authError}
        onAuthenticated={(u) => {
          setAuthError("");
          handleAuthenticated(u);
        }}
      />
    );
  }

  const navItems: { id: TabId; label: string; icon: React.ElementType }[] = [
    { id: "discover", label: "Discover", icon: Flame },
    { id: "rooms", label: "Rooms & PGs", icon: Home },
    { id: "squads", label: "Squads", icon: Users },
    { id: "chat", label: "Chat", icon: MessageCircle },
    { id: "living", label: "Living & Bills", icon: FileCheck2 },
    { id: "trust", label: "Trust", icon: Building2 },
    { id: "arch", label: "Architecture", icon: Cpu },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E85D3F] text-white font-black flex items-center justify-center text-lg shadow-xs">
              F
            </div>
            <div>
              <div className="text-base font-black tracking-tight text-zinc-900 leading-none">
                FlatMate
              </div>
              <div className="text-[11px] font-semibold text-zinc-500 mt-0.5">
                Pune Pilot · Shared Living
              </div>
            </div>
          </div>

          {/* Desktop Tabs */}
          <nav className="hidden xl:flex items-center gap-1 bg-stone-100 p-1 rounded-2xl">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    active ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? "text-[#E85D3F]" : ""}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* User Pill */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setShowQuiz(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-bold text-zinc-700 hover:border-zinc-400"
            >
              <Sliders className="w-3.5 h-3.5 text-[#E85D3F]" /> Quiz
            </button>
            <div className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-full bg-stone-100 border border-stone-200">
              <Avatar
                src={user.profile.avatar_url}
                name={user.profile.name}
                className="w-7 h-7 rounded-full text-[11px]"
              />
              <div className="hidden sm:block text-left">
                <div className="text-xs font-bold text-zinc-900 leading-none">{user.profile.name}</div>
                <div className="text-[10px] font-semibold text-emerald-700 flex items-center gap-0.5 mt-0.5">
                  <ShieldCheck className="w-3 h-3" /> {user.verification.trust_score}/100 Trust
                </div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl border border-stone-200 text-zinc-500 hover:text-zinc-900 hover:bg-stone-50"
              title="Sign out / Switch persona"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Scrollable Tabs */}
        <div className="xl:hidden flex items-center gap-1.5 px-4 pb-2.5 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  active ? "bg-zinc-900 text-white" : "bg-stone-100 text-zinc-600"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "discover" && (
          <DiscoverTab
            onOpenChat={(convId) => {
              setChatConvId(convId);
              setActiveTab("chat");
            }}
          />
        )}
        {activeTab === "rooms" && <RoomsTab />}
        {activeTab === "squads" && <SquadsTab />}
        {activeTab === "chat" && <ChatTab currentUser={user} initialConvId={chatConvId} />}
        {activeTab === "living" && <LivingTab />}
        {activeTab === "trust" && (
          <CommunitiesTrustTab currentUser={user} onUserUpdated={(u) => setUser(u)} />
        )}
        {activeTab === "arch" && <ArchitectureTab />}
      </main>

      {showQuiz && (
        <AuthOnboardingModal
          mode="quiz"
          currentUser={user}
          onAuthenticated={(u) => setUser(u)}
          onClose={() => setShowQuiz(false)}
        />
      )}
    </div>
  );
}
