import { customFetch } from "@workspace/api-client-react";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { Link, useLocation } from "wouter";
import {
  LogOut, MessageCircle, Wallet, ChevronLeft, ChevronRight,
  Palette, Sun, Moon, Contrast, Type, X, Minus, Plus, MessageSquarePlus,
  Zap, ImageIcon, Trash2, Lock, KeyRound, Loader2, Search, Sparkles, Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AIAvatar } from "@/components/AIAvatar";
import { AuroraOnboarding, hasCompletedOnboarding } from "@/components/AuroraOnboarding";
import { ProfileModal } from "@/components/ProfileModal";
import { LightningBolts } from "@/components/LightningBolts";
import { CurrencyWidget } from "@/components/CurrencyWidget";
import { FeedbackModal } from "@/components/FeedbackButton";
import { AlertsBell } from "@/components/AlertsBell";
import { QuickSearchPalette } from "@/components/QuickSearchPalette";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser, useClerk } from "@clerk/react";
import { useListClients, useListCashFlow } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import {
  NAV_GROUPS,
  CONFIG_NAV,
  BUSINESS_PROFILES,
  isItemAllowedForProfile,
  type BusinessProfile,
} from "@/lib/navigation";

const navGroups = NAV_GROUPS;
const BUSINESS_PROFILE_KEY = "yuki-business-profile";

function loadCachedProfile(): BusinessProfile {
  try {
    const saved = localStorage.getItem(BUSINESS_PROFILE_KEY);
    if (saved === "varejo" || saved === "oficina" || saved === "geral") return saved;
  } catch {}
  return "geral";
}

const STORAGE_KEY = "citr-customize";
const NAV_GROUPS_KEY = "citr-nav-groups";
const WALLPAPER_KEY = "citr-wallpaper";
const HIDDEN_TABS_KEY = (uid: string) => `citr-hidden-tabs-${uid}`;
const LOCKED_TABS_KEY = (uid: string) => `citr-locked-tabs-${uid}`;
const DASH_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function loadHiddenTabs(uid: string): string[] {
  try {
    const saved = localStorage.getItem(HIDDEN_TABS_KEY(uid));
    if (saved) return JSON.parse(saved);
  } catch {}
  return [];
}
function saveHiddenTabs(uid: string, tabs: string[]) {
  localStorage.setItem(HIDDEN_TABS_KEY(uid), JSON.stringify(tabs));
}
function loadLockedTabs(uid: string): string[] {
  try {
    const saved = localStorage.getItem(LOCKED_TABS_KEY(uid));
    if (saved) return JSON.parse(saved);
  } catch {}
  return [];
}
function saveLockedTabs(uid: string, tabs: string[]) {
  localStorage.setItem(LOCKED_TABS_KEY(uid), JSON.stringify(tabs));
}

interface CustomSettings {
  brightness: number;
  lightMode: boolean;
  highContrast: boolean;
  largeText: boolean;
  showLightning: boolean;
}

const defaults: CustomSettings = {
  brightness: 100,
  lightMode: false,
  highContrast: false,
  largeText: false,
  showLightning: true,
};

function loadSettings(): CustomSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...defaults, ...JSON.parse(saved) };
  } catch {}
  return defaults;
}

function applySettings(s: CustomSettings) {
  const root = document.documentElement;
  document.body.style.filter = s.brightness !== 100 ? `brightness(${s.brightness / 100})` : "";
  root.classList.toggle("light-theme", s.lightMode);
  root.classList.toggle("high-contrast", s.highContrast);
  root.style.fontSize = s.largeText ? "18px" : "";
}

function loadGroupCollapsed(): Record<string, boolean> {
  try {
    const saved = localStorage.getItem(NAV_GROUPS_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return {};
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [location, navigate] = useLocation();
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [contentClosed, setContentClosed] = useState(false);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(loadCachedProfile);
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<CustomSettings>(loadSettings);
  const [groupCollapsed, setGroupCollapsed] = useState<Record<string, boolean>>(loadGroupCollapsed);
  const [wallpaper, setWallpaper] = useState<string | null>(() => localStorage.getItem(WALLPAPER_KEY));
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  const handleWallpaperPick = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      localStorage.setItem(WALLPAPER_KEY, dataUrl);
      setWallpaper(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }, []);

  const clearWallpaper = useCallback(() => {
    localStorage.removeItem(WALLPAPER_KEY);
    setWallpaper(null);
  }, []);

  function toggleGroup(label: string) {
    setGroupCollapsed(prev => {
      const next = { ...prev, [label]: !prev[label] };
      localStorage.setItem(NAV_GROUPS_KEY, JSON.stringify(next));
      return next;
    });
  }
  const panelRef = useRef<HTMLDivElement>(null);
  const { user } = useUser();
  const { signOut } = useClerk();
  const logout = () => signOut({ redirectUrl: import.meta.env.BASE_URL });

  const userId = user?.externalId ?? user?.id ?? null;

  // Reopen the floating tab window whenever the user navigates to a tab
  useEffect(() => {
    setContentClosed(false);
  }, [location]);

  // Close the tab window on Escape when no modal/dialog is open on top
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showCustom || showProfile || showFeedback || showQuickSearch) return;
      if (document.querySelector('[role="dialog"]') || document.documentElement.classList.contains("modal-scroll-lock")) {
        return;
      }
      setContentClosed(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCustom, showProfile, showFeedback, showQuickSearch]);
  const [hiddenTabs, setHiddenTabs] = useState<string[]>([]);
  const [lockedTabs, setLockedTabs] = useState<string[]>([]);
  const [sessionUnlocked, setSessionUnlocked] = useState<string[]>([]);
  const [pinModal, setPinModal] = useState<{ open: boolean; targetHref: string; onSuccess?: () => void; label?: string }>({ open: false, targetHref: "" });
  const [sessionAdminUnlocked, setSessionAdminUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinVerifying, setPinVerifying] = useState(false);
  // Start as true so overlay never flickers on — set to false only if user loaded and not done
  const [onboardingDone, setOnboardingDone] = useState<boolean>(true);
  const [customTab, setCustomTab] = useState<"visual" | "abas">("visual");

  // Only evaluate onboarding/hidden tabs once we have a real userId (auth loaded)
  useEffect(() => {
    if (!userId) return;
    setHiddenTabs(loadHiddenTabs(userId));
    setLockedTabs(loadLockedTabs(userId));
    setOnboardingDone(hasCompletedOnboarding(userId));
  }, [userId]);

  function toggleHideTab(href: string) {
    if (!userId) return;
    setHiddenTabs(prev => {
      const next = prev.includes(href) ? prev.filter(h => h !== href) : [...prev, href];
      saveHiddenTabs(userId, next);
      return next;
    });
  }

  function toggleLockTab(href: string) {
    if (!userId) return;
    setLockedTabs(prev => {
      const next = prev.includes(href) ? prev.filter(h => h !== href) : [...prev, href];
      saveLockedTabs(userId, next);
      return next;
    });
    setSessionUnlocked(prev => prev.filter(h => h !== href));
  }

  function isVisible(href: string) { return !hiddenTabs.includes(href); }
  function isLocked(href: string) { return lockedTabs.includes(href); }
  function isUnlocked(href: string) { return sessionUnlocked.includes(href); }

  function handleLockedNavClick(e: React.MouseEvent, href: string) {
    if (isLocked(href) && !isUnlocked(href)) {
      e.preventDefault();
      setPinInput("");
      setPinError("");
      setPinModal({ open: true, targetHref: href });
    }
  }

  function handleAdminGate(onSuccess: () => void, label?: string) {
    if (!hasOwnerPin || sessionAdminUnlocked) { onSuccess(); return; }
    setPinInput("");
    setPinError("");
    setPinModal({ open: true, targetHref: "", onSuccess, label: label ?? "Área do Dono" });
  }

  async function verifyPin() {
    if (!pinInput || pinVerifying) return;
    setPinVerifying(true);
    setPinError("");
    try {
      const r = await customFetch(`${DASH_BASE}/api/settings/pin/verify`, { ...({
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      }), responseType: "response" });
      const data = await r.json();
      if (data.ok) {
        if (pinModal.onSuccess) {
          const cb = pinModal.onSuccess;
          setPinModal({ open: false, targetHref: "" });
          setPinInput("");
          setSessionAdminUnlocked(true);
          cb();
        } else {
          setSessionUnlocked(prev => [...prev, pinModal.targetHref]);
          const dest = pinModal.targetHref;
          setPinModal({ open: false, targetHref: "" });
          setPinInput("");
          navigate(dest);
        }
      } else {
        setPinError("PIN incorreto. Tente novamente.");
      }
    } catch {
      setPinError("Erro ao verificar PIN.");
    } finally {
      setPinVerifying(false);
    }
  }
  const { data: clients } = useListClients();
  const { data: cashflow = [] } = useListCashFlow();
  const { data: storeSettings } = useQuery<{ hasOwnerPin?: boolean; businessProfile?: BusinessProfile } | null>({
    queryKey: ["settings"],
    queryFn: async () => { const r = await customFetch(`${DASH_BASE}/api/settings`, { ...({ credentials: "include" }), responseType: "response" }); return r.ok ? r.json() : null; },
    staleTime: 60_000, retry: false,
  });
  const hasOwnerPin = !!storeSettings?.hasOwnerPin;
  const { toast } = useToast();

  useEffect(() => {
    const serverProfile = storeSettings?.businessProfile;
    if (serverProfile === "geral" || serverProfile === "varejo" || serverProfile === "oficina") {
      setBusinessProfile(serverProfile);
      localStorage.setItem(BUSINESS_PROFILE_KEY, serverProfile);
    }
  }, [storeSettings?.businessProfile]);

  const updateBusinessProfile = useMutation({
    mutationFn: async (nextProfile: BusinessProfile) => {
      const r = await customFetch(`${DASH_BASE}/api/settings/business-profile`, {
        ...({
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ businessProfile: nextProfile }),
        }),
        responseType: "response",
      });
      if (!r.ok) throw new Error("Não foi possível salvar o perfil do negócio.");
      return r.json();
    },
    onMutate: (nextProfile) => {
      setBusinessProfile(nextProfile);
      localStorage.setItem(BUSINESS_PROFILE_KEY, nextProfile);
    },
    onSuccess: (_data, nextProfile) => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      const label = BUSINESS_PROFILES.find((p) => p.id === nextProfile)?.label ?? nextProfile;
      toast({ title: `Perfil alterado para ${label}` });
    },
    onError: () => {
      toast({ title: "Erro ao salvar perfil do negócio.", variant: "destructive" });
    },
  });

  const visibleNavGroups = useMemo(() => {
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => isItemAllowedForProfile(item, businessProfile)),
      }))
      .filter((group) => group.items.length > 0);
  }, [businessProfile]);

  const balance = (cashflow as any[]).reduce((acc: number, e: any) =>
    e.type === "income" ? acc + e.amount : acc - e.amount, 0);

  useEffect(() => {
    applySettings(settings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowCustom(false);
      }
    }
    if (showCustom) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showCustom]);

  useEffect(() => {
    if (!clients) return;
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const todayStr = `${mm}-${dd}`;
    const birthdays = clients.filter(
      (c) => c.birthday && c.birthday.substring(5) === todayStr
    );
    if (birthdays.length > 0) {
      toast({
        title: "🎉 Aniversariantes de Hoje!",
        description: birthdays.map((b) => b.name).join(", "),
        duration: 10000,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients]);

  const update = (patch: Partial<CustomSettings>) => setSettings(s => ({ ...s, ...patch }));
  const resetSettings = () => setSettings(defaults);

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.primaryEmailAddress?.emailAddress || "Usuário";

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col md:flex-row md:items-start"
      translate="no"
      style={wallpaper ? { backgroundImage: `url(${wallpaper})`, backgroundSize: "cover", backgroundPosition: "center", backgroundAttachment: "fixed" } : undefined}
    >
      {settings.showLightning && <LightningBolts />}
      <input ref={wallpaperInputRef} type="file" accept="image/*" className="hidden" onChange={handleWallpaperPick} />
      {/* Sidebar */}
      <aside
        onClick={() => { if (contentClosed) setContentClosed(false); }}
        className={cn(
          "shrink-0 border-b md:border-b-0 md:border-r border-white/10 bg-black/20 backdrop-blur-xl flex flex-col z-20 transition-all duration-300",
          navCollapsed ? "md:w-[68px]" : "md:w-64"
        )}
      >
        {/* Logo + toggle */}
        <div className="flex items-center gap-3 px-3 py-4 border-b border-white/5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/30 shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          {!navCollapsed && (
            <div className="hidden md:block min-w-0">
              <span className="font-display font-bold text-base text-white block truncate leading-tight">Yuki Sistema</span>
              <span className="text-[10px] text-violet-300/70 block truncate">Gestão Inteligente</span>
            </div>
          )}
          <button onClick={() => setNavCollapsed(v => !v)}
            className="hidden md:flex ml-auto shrink-0 text-muted-foreground hover:text-white transition-colors p-1 rounded-lg hover:bg-white/5">
            {navCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* User + balance + business profile */}
        {!navCollapsed && (
          <div className="hidden md:block px-3 py-3 border-b border-white/5 space-y-2.5">
            <button onClick={() => setShowProfile(true)} className="w-full text-left hover:bg-white/5 rounded-xl px-2 py-1.5 -mx-2 transition-colors group">
              <span className="block text-xs text-muted-foreground group-hover:text-primary/70 transition-colors">Meu perfil</span>
              <span className="block text-sm font-semibold text-white truncate group-hover:text-primary transition-colors">{displayName}</span>
            </button>
            <div className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-xl border",
              balance >= 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-destructive/10 border-destructive/30"
            )}>
              <Wallet className={cn("w-4 h-4 shrink-0", balance >= 0 ? "text-emerald-400" : "text-destructive")} />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground leading-none">Caixa</p>
                <p className={cn("text-sm font-bold", balance >= 0 ? "text-emerald-400" : "text-destructive")}>
                  {formatCurrency(balance)}
                </p>
              </div>
            </div>

            {/* Business profile switcher */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-0.5">
                <Building2 className="w-3 h-3 text-violet-400" />
                <span>Perfil do Negócio</span>
              </div>
              <div className="grid grid-cols-3 gap-1 bg-black/30 p-1 rounded-xl border border-white/5">
                {BUSINESS_PROFILES.map((profile) => {
                  const active = businessProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      title={profile.description}
                      onClick={() => {
                        if (!active) updateBusinessProfile.mutate(profile.id);
                      }}
                      className={cn(
                        "py-1 px-1.5 rounded-lg text-[11px] font-semibold transition-all truncate",
                        active
                          ? "bg-primary/25 text-violet-200 border border-primary/40 shadow-sm"
                          : "text-muted-foreground hover:text-white hover:bg-white/5 border border-transparent"
                      )}
                    >
                      {profile.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Search trigger */}
            <button
              type="button"
              onClick={() => setShowQuickSearch(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-muted-foreground hover:text-white transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span className="flex-1 text-left truncate">Busca rápida...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-black/40 border border-white/10 rounded text-violet-300">
                Ctrl K
              </kbd>
            </button>
          </div>
        )}

        {navCollapsed && (
          <div className={cn(
            "hidden md:flex items-center justify-center my-2 mx-auto w-9 h-9 rounded-xl border shrink-0",
            balance >= 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-destructive/10 border-destructive/30"
          )} title={`Caixa: ${formatCurrency(balance)}`}>
            <Wallet className={cn("w-4 h-4", balance >= 0 ? "text-emerald-400" : "text-destructive")} />
          </div>
        )}

        {/* Nav */}
        <nav className="flex md:flex-col gap-1 flex-1 p-2 overflow-x-auto md:overflow-y-auto md:overflow-x-visible no-scrollbar">
          {/* Mobile: flat list */}
          <div className="flex md:hidden gap-1 overflow-x-auto no-scrollbar w-full">
            {visibleNavGroups.flatMap(g => g.items).filter(item => isVisible(item.href)).map(item => {
              const isActive = location.startsWith(item.href);
              const locked = isLocked(item.href) && !isUnlocked(item.href);
              return (
                <Link key={item.href} href={item.href} onClick={e => handleLockedNavClick(e, item.href)}>
                  <div className={cn(
                    "flex flex-col items-center px-3 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap min-w-[56px]",
                    isActive ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-white/5"
                  )}>
                    {locked ? <Lock className="w-5 h-5 text-amber-400" /> : <item.icon className="w-5 h-5" />}
                    <span className="text-[10px] mt-0.5 font-medium">{item.name.split(" ")[0]}</span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop: grouped collapsible */}
          <div className="hidden md:flex md:flex-col gap-0.5 w-full">
            {visibleNavGroups.map(group => {
              const isCollapsed = !!groupCollapsed[group.label];
              const hasActive = group.items.some(i => location.startsWith(i.href));
              const GroupIcon = group.icon;
              return (
                <div key={group.label} className="mb-0.5">
                  {/* Group header — clickable to collapse */}
                  {!navCollapsed && (
                    <button
                      onClick={() => toggleGroup(group.label)}
                      className={cn(
                        "w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all group cursor-pointer",
                        "hover:bg-white/5 mt-1",
                      )}
                    >
                      <GroupIcon className={cn("w-3.5 h-3.5 shrink-0", group.color || "text-muted-foreground")} />
                      <span className={cn(
                        "text-[10px] font-bold uppercase tracking-wider transition-colors flex-1 text-left",
                        hasActive && isCollapsed
                          ? group.color || "text-primary/80"
                          : cn(group.color || "text-muted-foreground/50", "opacity-80 group-hover:opacity-100")
                      )}>
                        {group.label}
                      </span>
                      <span className={cn(
                        "transition-transform duration-200 shrink-0",
                        isCollapsed ? "rotate-0" : "rotate-90"
                      )}>
                        <ChevronRight className="w-3 h-3 text-muted-foreground/40 group-hover:text-muted-foreground/70" />
                      </span>
                    </button>
                  )}

                  {/* Collapsed sidebar: one icon per group */}
                  {navCollapsed && (() => {
                    const visibleItems = group.items.filter(item => isVisible(item.href));
                    if (visibleItems.length === 0) return null;
                    const hasActive = visibleItems.some(i => location.startsWith(i.href));
                    const firstHref = visibleItems[0].href;
                    const GroupIcon = group.icon;
                    return (
                      <Link href={firstHref}>
                        <div className={cn(
                          "flex items-center justify-center w-10 h-10 mx-auto rounded-xl transition-all duration-150 cursor-pointer",
                          hasActive
                            ? "bg-primary/20 text-primary border border-primary/30"
                            : "hover:bg-white/5 text-muted-foreground hover:text-foreground"
                        )} title={group.label}>
                          <GroupIcon className="w-5 h-5 shrink-0" />
                        </div>
                      </Link>
                    );
                  })()}

                  {/* Expanded sidebar: collapsible items */}
                  {!navCollapsed && (
                    <div className={cn(
                      "overflow-hidden transition-all duration-200 ease-in-out",
                      isCollapsed ? "max-h-0 opacity-0" : "max-h-[600px] opacity-100"
                    )}>
                      <div className="flex flex-col gap-0.5 pb-0.5">
                        {group.items.filter(item => isVisible(item.href)).map(item => {
                          const isActive = location.startsWith(item.href);
                          const locked = isLocked(item.href) && !isUnlocked(item.href);
                          return (
                            <Link key={item.href} href={item.href} onClick={e => handleLockedNavClick(e, item.href)}>
                              <div className={cn(
                                "flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-150 cursor-pointer ml-1",
                                isActive
                                  ? "bg-primary/20 text-primary border border-primary/30"
                                  : locked
                                    ? "hover:bg-amber-500/10 text-amber-400/60 hover:text-amber-400"
                                    : "hover:bg-white/5 text-muted-foreground hover:text-foreground"
                              )}>
                                {locked ? <Lock className="w-4 h-4 shrink-0 text-amber-400" /> : <item.icon className={cn("w-4 h-4 shrink-0", isActive ? "text-primary" : "")} />}
                                <span className="font-medium text-sm flex-1">{item.name}</span>
                                {locked && <Lock className="w-3 h-3 ml-auto text-amber-400/50 shrink-0" />}
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Separator when expanded */}
                  {!navCollapsed && !isCollapsed && (
                    <div className="h-px bg-white/5 mx-2 mt-1 mb-0.5" />
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Bottom actions */}
        <div className="hidden md:flex flex-col gap-1 p-2 border-t border-white/5 relative">

          {/* Customization Panel */}
          {showCustom && (
            <div
              ref={panelRef}
              className="absolute bottom-full left-0 right-0 mb-2 mx-2 bg-[#1a0a2e] border border-white/10 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden z-50"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
                <span className="text-sm font-semibold text-white">Personalização</span>
                <div className="flex items-center gap-2">
                  <button onClick={resetSettings} className="text-xs text-muted-foreground hover:text-white transition-colors px-2 py-0.5 rounded-lg hover:bg-white/5">
                    Resetar
                  </button>
                  <button onClick={() => setShowCustom(false)} className="text-muted-foreground hover:text-white transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Tab switcher */}
              <div className="flex gap-1 mx-4 mt-3 mb-0 bg-black/30 p-1 rounded-xl">
                <button
                  onClick={() => setCustomTab("visual")}
                  className={cn(
                    "flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all",
                    customTab === "visual" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-white"
                  )}
                >
                  Visual
                </button>
                <button
                  onClick={() => handleAdminGate(() => setCustomTab("abas"), "Gerenciar Abas")}
                  className={cn(
                    "flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1",
                    customTab === "abas" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-white"
                  )}
                >
                  Abas ({hiddenTabs.length > 0 ? `${hiddenTabs.length} oculta${hiddenTabs.length > 1 ? "s" : ""}` : "todas visíveis"})
                  {hasOwnerPin && !sessionAdminUnlocked && <Lock className="w-3 h-3 text-amber-400/70 shrink-0" />}
                </button>
              </div>

              {customTab === "visual" && <div className="p-4 space-y-5">
                {/* Brightness */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm text-white/80">
                      <Sun className="w-4 h-4 text-yellow-400" />
                      <span>Brilho</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{settings.brightness}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => update({ brightness: Math.max(40, settings.brightness - 10) })}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors">
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="range" min={40} max={100} step={5}
                      value={settings.brightness}
                      onChange={e => update({ brightness: parseInt(e.target.value) })}
                      className="flex-1 accent-primary h-1.5 rounded-full cursor-pointer"
                    />
                    <button onClick={() => update({ brightness: Math.min(100, settings.brightness + 10) })}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors">
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Theme toggle */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-white/80 mb-2">
                    {settings.lightMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-400" />}
                    <span>Tema</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => update({ lightMode: false })}
                      className={cn(
                        "flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-all",
                        !settings.lightMode
                          ? "border-primary/50 bg-primary/10 text-primary"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                      )}
                    >
                      <Moon className="w-4 h-4" />
                      Escuro
                    </button>
                    <button
                      onClick={() => update({ lightMode: true })}
                      className={cn(
                        "flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-medium transition-all",
                        settings.lightMode
                          ? "border-primary/50 bg-primary/10 text-primary"
                          : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                      )}
                    >
                      <Sun className="w-4 h-4" />
                      Claro
                    </button>
                  </div>
                </div>

                {/* High contrast */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-white/80">
                    <Contrast className="w-4 h-4 text-purple-400" />
                    <span>Alto Contraste</span>
                  </div>
                  <button
                    onClick={() => update({ highContrast: !settings.highContrast })}
                    className={cn(
                      "relative w-11 h-6 rounded-full transition-colors",
                      settings.highContrast ? "bg-primary" : "bg-white/10"
                    )}
                  >
                    <span className={cn(
                      "absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform",
                      settings.highContrast ? "translate-x-5.5 left-0.5" : "left-0.5"
                    )} style={{ transform: settings.highContrast ? "translateX(20px)" : "translateX(0)" }} />
                  </button>
                </div>

                {/* Large text */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-white/80">
                    <Type className="w-4 h-4 text-green-400" />
                    <span>Texto Maior</span>
                  </div>
                  <button
                    onClick={() => update({ largeText: !settings.largeText })}
                    className={cn(
                      "relative w-11 h-6 rounded-full transition-colors",
                      settings.largeText ? "bg-primary" : "bg-white/10"
                    )}
                  >
                    <span
                      className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform"
                      style={{ transform: settings.largeText ? "translateX(20px)" : "translateX(0)" }}
                    />
                  </button>
                </div>

                {/* Lightning bolts */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-white/80">
                    <Zap className="w-4 h-4 text-yellow-400" />
                    <span>Raios na tela</span>
                  </div>
                  <button
                    onClick={() => update({ showLightning: !settings.showLightning })}
                    className={cn(
                      "relative w-11 h-6 rounded-full transition-colors",
                      settings.showLightning ? "bg-primary" : "bg-white/10"
                    )}
                  >
                    <span
                      className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform"
                      style={{ transform: settings.showLightning ? "translateX(20px)" : "translateX(0)" }}
                    />
                  </button>
                </div>

                {/* Wallpaper */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-white/80">
                    <ImageIcon className="w-4 h-4 text-pink-400" />
                    <span>Papel de Parede</span>
                  </div>
                  {wallpaper ? (
                    <div className="relative rounded-xl overflow-hidden border border-white/10">
                      <img src={wallpaper} alt="Papel de parede" className="w-full h-20 object-cover" />
                      <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40">
                        <button
                          onClick={() => wallpaperInputRef.current?.click()}
                          className="px-2 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs text-white transition-colors flex items-center gap-1"
                        >
                          <ImageIcon className="w-3 h-3" /> Trocar
                        </button>
                        <button
                          onClick={clearWallpaper}
                          className="px-2 py-1 rounded-lg bg-red-500/40 hover:bg-red-500/60 text-xs text-white transition-colors flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Remover
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => wallpaperInputRef.current?.click()}
                      className="w-full h-16 rounded-xl border border-dashed border-white/15 bg-white/3 hover:bg-white/8 hover:border-white/25 transition-all flex flex-col items-center justify-center gap-1 text-muted-foreground hover:text-white/70"
                    >
                      <ImageIcon className="w-5 h-5" />
                      <span className="text-xs">Escolher da galeria</span>
                    </button>
                  )}
                </div>
              </div>}

              {/* Abas tab */}
              {customTab === "abas" && (
                <div className="px-4 py-3">
                  <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                    Ative ou desative as abas do menu. As páginas continuam existindo — apenas ficam ocultas da navegação. Configuração exclusiva da sua conta.
                  </p>
                  <div className="space-y-0.5 max-h-[320px] overflow-y-auto no-scrollbar pr-1">
                    {visibleNavGroups.map(group => {
                      const GroupIcon = group.icon;
                      return (
                      <div key={group.label} className="mb-2">
                        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-1 mb-1">
                          <GroupIcon className={cn("w-3 h-3", group.color || "text-muted-foreground/60")} />
                          <span className={group.color || "text-muted-foreground/50"}>{group.label}</span>
                        </p>
                        {group.items.map(item => {
                          const visible = isVisible(item.href);
                          const locked = isLocked(item.href);
                          const Icon = item.icon;
                          return (
                            <div key={item.href} className={cn("flex items-center gap-1.5 px-2 py-1.5 rounded-xl", !visible && "opacity-50")}>
                              <Icon className={cn("w-3.5 h-3.5 shrink-0", visible ? "text-primary" : "text-muted-foreground")} />
                              <span className={cn("flex-1 text-xs font-medium truncate", visible ? "text-white/80" : "text-muted-foreground line-through")}>
                                {item.name}
                              </span>
                              <button onClick={() => toggleLockTab(item.href)}
                                className={cn("p-1 rounded-lg transition-all shrink-0", locked ? "text-amber-400 bg-amber-500/10" : "text-muted-foreground/30 hover:text-muted-foreground hover:bg-white/5")}
                                title={locked ? "Remover cadeado" : "Bloquear com PIN"}>
                                <Lock className="w-3 h-3" />
                              </button>
                              <button onClick={() => toggleHideTab(item.href)} className="shrink-0" title={visible ? "Ocultar" : "Mostrar"}>
                                <div className={cn("relative w-9 h-5 rounded-full transition-colors", visible ? "bg-primary" : "bg-white/10")}>
                                  <span className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
                                    style={{ transform: visible ? "translateX(16px)" : "translateX(0)" }} />
                                </div>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      );
                    })}
                  </div>
                  {hiddenTabs.length > 0 && (
                    <button
                      onClick={() => { if (userId) saveHiddenTabs(userId, []); setHiddenTabs([]); }}
                      className="w-full mt-3 py-1.5 rounded-xl border border-white/10 text-xs text-muted-foreground hover:text-white hover:bg-white/5 transition-colors"
                    >
                      Mostrar todas as abas
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Currency widgets */}
          {!navCollapsed && <CurrencyWidget />}

          {/* Pinned config links */}
          <div className={cn("border-t border-white/5 pt-1", navCollapsed ? "mt-1" : "mt-1")}>
            {CONFIG_NAV.map(item => {
              const isActive = location.startsWith(item.href);
              const adminLocked = hasOwnerPin && !sessionAdminUnlocked;
              return (
                <div
                  key={item.href}
                  onClick={() => handleAdminGate(() => navigate(item.href), item.name)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-150 cursor-pointer",
                    navCollapsed ? "justify-center px-2" : "",
                    isActive
                      ? "bg-primary/20 text-primary border border-primary/30"
                      : "hover:bg-white/5 text-muted-foreground hover:text-foreground"
                  )} title={navCollapsed ? item.name : undefined}>
                  <item.icon className={cn("w-4 h-4 shrink-0", isActive ? "text-primary" : "")} />
                  {!navCollapsed && <span className="font-medium text-sm flex-1">{item.name}</span>}
                  {!navCollapsed && adminLocked && <Lock className="w-3 h-3 text-amber-400/70 shrink-0" />}
                </div>
              );
            })}
          </div>
          <div className="h-px bg-white/10 mx-2 my-1" />

          {/* Personalizar button */}
          <button
            onClick={() => setShowCustom(v => !v)}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : "",
              showCustom
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-white hover:bg-white/5"
            )}
            title="Personalizar"
          >
            <Palette className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Personalizar</span>}
          </button>

          {/* Feedback */}
          <button
            onClick={() => setShowFeedback(true)}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10",
              navCollapsed ? "justify-center px-2" : ""
            )}
            title="Sua Opinião"
          >
            <MessageSquarePlus className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Sua Opinião</span>}
          </button>

          {/* Support */}
          <a href="https://chat.whatsapp.com/ILLfbFvwwqn98FTMiu3o7S?s=cl&p=a&mlu=1" target="_blank" rel="noopener noreferrer"
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : ""
            )} title="Suporte WhatsApp">
            <MessageCircle className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Suporte</span>}
          </a>

          {/* Logout */}
          <button onClick={logout}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-colors",
              navCollapsed ? "justify-center px-2" : ""
            )} title="Sair">
            <LogOut className="w-5 h-5 shrink-0" />
            {!navCollapsed && <span className="font-medium text-sm">Sair</span>}
          </button>
        </div>
      </aside>

      {/* Main content — sticky window that follows viewport scroll, closable via X or ESC */}
      {!contentClosed ? (
        <main className="flex-1 min-w-0 md:sticky md:top-0 md:h-screen flex flex-col relative z-10 min-h-screen md:min-h-0">
          {/* Top bar with quick search, alerts bell and close (X) button */}
          <div className="shrink-0 sticky top-0 z-30 flex justify-between md:justify-end items-center gap-3 px-4 md:px-8 py-2 bg-background/85 backdrop-blur-md border-b border-white/5">
            <button
              type="button"
              onClick={() => setShowQuickSearch(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-muted-foreground hover:text-white transition-colors"
              title="Busca rápida (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5 text-violet-400" />
              <span>Buscar telas, produtos ou clientes...</span>
              <kbd className="hidden sm:inline-flex px-1.5 py-0.5 text-[10px] font-mono bg-black/40 border border-white/10 rounded text-violet-300">
                Ctrl K
              </kbd>
            </button>
            <AlertsBell />
            <button
              type="button"
              onClick={() => setContentClosed(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-red-500/20 border border-white/10 hover:border-red-500/30 text-xs text-muted-foreground hover:text-white transition-colors"
              title="Fechar janela da aba (ESC)"
              aria-label="Fechar janela da aba"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline text-[11px]">Esc</span>
            </button>
          </div>
          <div data-app-scroll-container className="flex-1 overflow-y-auto p-4 md:p-8 relative">
            <div className="absolute top-[-20%] right-[-10%] w-[500px] h-[500px] bg-primary/20 rounded-full blur-[120px] pointer-events-none opacity-40" />
            <div className="relative z-10 max-w-6xl mx-auto">{children}</div>
          </div>
        </main>
      ) : (
        <div className="flex-1 min-w-0 md:sticky md:top-0 md:h-screen flex items-center justify-center p-6 relative z-10">
          <div className="flex flex-col items-center gap-3 text-center bg-black/30 border border-white/10 backdrop-blur-md rounded-2xl px-6 py-5">
            <p className="text-sm text-muted-foreground">
              Janela ocultada. Selecione uma aba no menu lateral ou clique abaixo para reabrir.
            </p>
            <button
              type="button"
              onClick={() => setContentClosed(false)}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
            >
              Reabrir janela da aba
            </button>
          </div>
        </div>
      )}

      {/* PIN Modal */}
      <ModalPortal open={pinModal.open} onClose={() => setPinModal({ open: false, targetHref: "" })}>
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0f0f14] border border-white/10 rounded-2xl p-8 w-full max-w-xs max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col items-center gap-5">
            <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center">
              <Lock className="w-7 h-7 text-amber-400" />
            </div>
            <div className="text-center">
              <h2 className="text-lg font-bold text-white">{pinModal.label ?? "Aba Protegida"}</h2>
              <p className="text-xs text-muted-foreground mt-1">
                {pinModal.onSuccess
                  ? "Esta área é restrita ao dono. Digite o PIN para continuar."
                  : "Digite o PIN do dono para acessar esta seção."}
              </p>
            </div>
            <div className="w-full space-y-3">
              <input
                type="password" inputMode="numeric" maxLength={8}
                value={pinInput}
                onChange={e => { setPinInput(e.target.value.replace(/\D/g, "")); setPinError(""); }}
                onKeyDown={e => e.key === "Enter" && verifyPin()}
                placeholder="PIN (4-8 dígitos)"
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-xl tracking-[0.5em] font-mono outline-none focus:border-amber-500/50"
                autoFocus
              />
              {pinError && (
                <p className="text-xs text-red-400 text-center">{pinError}</p>
              )}
              <button onClick={verifyPin} disabled={pinInput.length < 4 || pinVerifying}
                className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2">
                {pinVerifying ? <><Loader2 className="w-4 h-4 animate-spin" /> Verificando...</> : <><KeyRound className="w-4 h-4" /> Entrar</>}
              </button>
              <button onClick={() => setPinModal({ open: false, targetHref: "" })}
                className="w-full text-xs text-muted-foreground hover:text-white transition-colors py-1">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      </ModalPortal>

      <QuickSearchPalette
        open={showQuickSearch}
        onOpenChange={setShowQuickSearch}
        businessProfile={businessProfile}
      />
      <AIAvatar />
      <FeedbackModal open={showFeedback} onClose={() => setShowFeedback(false)} />
      <ProfileModal
        open={showProfile}
        onClose={() => setShowProfile(false)}
        userName={displayName}
        userAvatar={user?.imageUrl ?? undefined}
      />
      {!onboardingDone && userId && (
        <AuroraOnboarding
          userId={userId}
          onComplete={() => setOnboardingDone(true)}
        />
      )}
    </div>
  );
}
