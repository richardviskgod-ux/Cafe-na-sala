import { customFetch } from "@workspace/api-client-react";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { Link, useLocation } from "wouter";
import {
  LogOut, MessageCircle, Wallet, ChevronDown,
  Palette, Sun, Moon, Contrast, Type, X, Minus, Plus, MessageSquarePlus,
  Zap, ImageIcon, Trash2, Lock, KeyRound, Loader2, Search, Sparkles,
  Building2, Coins, Trophy, Store, Settings2, User as UserIcon,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { AIAvatar } from "@/components/AIAvatar";
import { AuroraOnboarding, hasCompletedOnboarding } from "@/components/AuroraOnboarding";
import { ProfileModal } from "@/components/ProfileModal";
import { LightningBolts } from "@/components/LightningBolts";
import { CurrencyWidget } from "@/components/CurrencyWidget";
import { FeedbackModal } from "@/components/FeedbackButton";
import { AlertsBell } from "@/components/AlertsBell";
import { QuickSearchPalette } from "@/components/QuickSearchPalette";
import { FloatingWindow } from "@/components/FloatingWindow";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser, useClerk } from "@clerk/react";
import { useListClients, useListCashFlow } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import {
  NAV_GROUPS,
  CONFIG_NAV,
  BUSINESS_PROFILES,
  getAllSearchableRoutes,
  isItemAllowedForProfile,
  type BusinessProfile,
} from "@/lib/navigation";

const navGroups = NAV_GROUPS;
const BUSINESS_PROFILE_KEY = "yuki-business-profile";
const STORAGE_KEY = "citr-customize";
const WALLPAPER_KEY = "citr-wallpaper";
const HIDDEN_TABS_KEY = (uid: string) => `citr-hidden-tabs-${uid}`;
const LOCKED_TABS_KEY = (uid: string) => `citr-locked-tabs-${uid}`;
const DASH_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function loadCachedProfile(): BusinessProfile {
  try {
    const saved = localStorage.getItem(BUSINESS_PROFILE_KEY);
    if (saved === "varejo" || saved === "oficina" || saved === "geral") return saved;
  } catch {}
  return "geral";
}

function loadHiddenTabs(uid: string): string[] {
  try {
    const saved = localStorage.getItem(HIDDEN_TABS_KEY(uid));
    if (saved) return JSON.parse(saved);
  } catch {}
  return [];
}

function loadLockedTabs(uid: string): string[] {
  try {
    const saved = localStorage.getItem(LOCKED_TABS_KEY(uid));
    if (saved) return JSON.parse(saved);
  } catch {}
  return [];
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

interface YukiCoinMeSummary {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  isPlatformOwner: boolean;
  unclaimedCount: number;
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [location, navigate] = useLocation();
  const [showCustom, setShowCustom] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [profileTab, setProfileTab] = useState<"perfil" | "missoes">("perfil");
  const [showFeedback, setShowFeedback] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [windowState, setWindowState] = useState<"open" | "minimized" | "closed">("open");
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>(loadCachedProfile);
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<CustomSettings>(loadSettings);
  const [wallpaper, setWallpaper] = useState<string | null>(() => localStorage.getItem(WALLPAPER_KEY));
  const wallpaperInputRef = useRef<HTMLInputElement>(null);

  const { user } = useUser();
  const { signOut } = useClerk();
  const logout = () => signOut({ redirectUrl: import.meta.env.BASE_URL });
  const userId = user?.externalId ?? user?.id ?? null;

  const [onboardingDone, setOnboardingDone] = useState(true);
  const [hiddenTabs, setHiddenTabs] = useState<string[]>([]);
  const [lockedTabs, setLockedTabs] = useState<string[]>([]);
  const [sessionUnlocked, setSessionUnlocked] = useState<string[]>([]);
  const [sessionAdminUnlocked, setSessionAdminUnlocked] = useState(false);
  const [pinModal, setPinModal] = useState<{ open: boolean; targetHref: string; label?: string; onSuccess?: () => void }>({
    open: false,
    targetHref: "",
  });
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinVerifying, setPinVerifying] = useState(false);

  const openMenuHover = useCallback((key: string) => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    setHoveredMenu(key);
  }, []);

  const scheduleCloseMenu = useCallback(() => {
    if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = window.setTimeout(() => {
      setHoveredMenu(null);
    }, 140);
  }, []);

  // Reopen floating window whenever route changes
  useEffect(() => {
    setWindowState("open");
    setHoveredMenu(null);
  }, [location]);

  // ESC closes the floating window when no modal/dialog is open on top
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showCustom || showProfile || showFeedback || showQuickSearch || pinModal.open) return;
      if (document.querySelector('[role="dialog"]') || document.documentElement.classList.contains("modal-scroll-lock")) {
        return;
      }
      setHoveredMenu(null);
      setWindowState("closed");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCustom, showProfile, showFeedback, showQuickSearch, pinModal.open]);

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

  useEffect(() => {
    if (!userId) return;
    setOnboardingDone(hasCompletedOnboarding(userId));
    setHiddenTabs(loadHiddenTabs(userId));
    setLockedTabs(loadLockedTabs(userId));

    const handleTabsChange = () => {
      setHiddenTabs(loadHiddenTabs(userId));
      setLockedTabs(loadLockedTabs(userId));
    };
    window.addEventListener("citr-tabs-changed", handleTabsChange);
    return () => window.removeEventListener("citr-tabs-changed", handleTabsChange);
  }, [userId]);

  const isVisible = (href: string) => !hiddenTabs.includes(href);
  const isLocked = (href: string) => lockedTabs.includes(href);
  const isUnlocked = (href: string) => sessionUnlocked.includes(href);

  function handleLockedNavClick(e: React.MouseEvent, href: string) {
    setHoveredMenu(null);
    setWindowState("open");
    if (isLocked(href) && !isUnlocked(href)) {
      e.preventDefault();
      setPinInput("");
      setPinError("");
      setPinModal({ open: true, targetHref: href });
    }
  }

  function requirePinThen(label: string, action: () => void) {
    if (!hasOwnerPin || sessionAdminUnlocked) {
      action();
      return;
    }
    setPinInput("");
    setPinError("");
    setPinModal({ open: true, targetHref: "", label, onSuccess: action });
  }

  async function verifyPin() {
    if (pinInput.length < 4) return;
    setPinVerifying(true);
    setPinError("");
    try {
      const r = await customFetch(`${DASH_BASE}/api/settings/pin/verify`, {
        ...({
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: pinInput }),
        }),
        responseType: "response",
      });
      const data = await r.json();
      if (data.ok) {
        if (pinModal.onSuccess) {
          const cb = pinModal.onSuccess;
          setPinModal({ open: false, targetHref: "" });
          setPinInput("");
          setSessionAdminUnlocked(true);
          cb();
        } else {
          setSessionUnlocked((prev) => [...prev, pinModal.targetHref]);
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
    queryFn: async () => {
      const r = await customFetch(`${DASH_BASE}/api/settings`, { ...({ credentials: "include" }), responseType: "response" });
      return r.ok ? r.json() : null;
    },
    staleTime: 60_000,
    retry: false,
  });

  const { data: yukiMe } = useQuery<YukiCoinMeSummary | null>({
    queryKey: ["yuki-coin-me"],
    queryFn: async () => {
      const r = await fetch(`${DASH_BASE}/api/yuki-coin/me`, { credentials: "include" });
      return r.ok ? r.json() : null;
    },
    staleTime: 30_000,
    retry: false,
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
        items: group.items.filter((item) => isItemAllowedForProfile(item, businessProfile) && isVisible(item.href)),
      }))
      .filter((group) => group.items.length > 0);
  }, [businessProfile, hiddenTabs]);

  const activeRouteMeta = useMemo(() => {
    const allRoutes = getAllSearchableRoutes();
    const matched = allRoutes.find((r) => location === r.href || location.startsWith(`${r.href}/`));
    const matchedGroup = navGroups.find((g) => g.items.some((i) => location === i.href || location.startsWith(`${i.href}/`)));
    return {
      title: matched?.name ?? "Yuki Sistema",
      subtitle: matchedGroup?.label,
      icon: matched?.icon ?? Sparkles,
    };
  }, [location]);

  const activeProfileLabel = BUSINESS_PROFILES.find((p) => p.id === businessProfile)?.shortLabel ?? "Geral";

  const balance = (cashflow as any[]).reduce(
    (acc: number, e: any) => (e.type === "income" ? acc + e.amount : acc - e.amount),
    0,
  );

  useEffect(() => {
    applySettings(settings);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (!clients) return;
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const todayStr = `${mm}-${dd}`;
    const birthdays = clients.filter((c) => c.birthday && c.birthday.substring(5) === todayStr);
    if (birthdays.length > 0) {
      toast({
        title: "🎉 Aniversariantes de Hoje!",
        description: birthdays.map((b) => b.name).join(", "),
        duration: 10000,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients]);

  const update = (patch: Partial<CustomSettings>) => setSettings((s) => ({ ...s, ...patch }));
  const resetSettings = () => setSettings(defaults);

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.primaryEmailAddress?.emailAddress ||
    "Usuário";

  const openProfileAt = (tab: "perfil" | "missoes") => {
    setHoveredMenu(null);
    setProfileTab(tab);
    setShowProfile(true);
  };

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col relative overflow-x-hidden"
      translate="no"
      style={
        wallpaper
          ? {
              backgroundImage: `url(${wallpaper})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundAttachment: "fixed",
            }
          : undefined
      }
    >
      {settings.showLightning && <LightningBolts />}
      <input ref={wallpaperInputRef} type="file" accept="image/*" className="hidden" onChange={handleWallpaperPick} />

      {/* ── BARRA SUPERIOR HORIZONTAL EM FILA + HOVER AUTOMÁTICO ── */}
      <header className="sticky top-0 z-40 h-[60px] w-full bg-[#0b0418]/92 backdrop-blur-2xl border-b border-white/10 shadow-lg shadow-black/30">
        <div className="h-full max-w-[1600px] mx-auto px-3 sm:px-4 flex items-center justify-between gap-2">
          {/* Esquerda: Logo + Abas Principais em Fila Horizontal */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <Link
              href="/dashboard"
              onClick={() => setWindowState("open")}
              className="flex items-center gap-2 pr-2 sm:pr-3 mr-1 border-r border-white/10 shrink-0 group"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-md shadow-primary/30 shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="hidden xl:block leading-tight">
                <span className="font-display font-bold text-sm text-white block">Yuki Sistema</span>
                <span className="text-[10px] text-violet-300/70 block">Gestão Inteligente</span>
              </div>
            </Link>

            {/* Fila horizontal das abas principais com dropdown automático no hover */}
            <nav
              aria-label="Navegação principal"
              className="flex items-center gap-1 overflow-x-auto xl:overflow-visible no-scrollbar py-1"
            >
              {visibleNavGroups.map((group) => {
                const GroupIcon = group.icon;
                const isGroupActive = group.items.some(
                  (i) => location === i.href || location.startsWith(`${i.href}/`),
                );
                const isOpen = hoveredMenu === group.label;
                const firstHref = group.items[0]?.href ?? "/dashboard";

                return (
                  <div
                    key={group.label}
                    className="relative shrink-0"
                    onMouseEnter={() => openMenuHover(group.label)}
                    onMouseLeave={scheduleCloseMenu}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isOpen) {
                          setHoveredMenu(null);
                        } else {
                          openMenuHover(group.label);
                        }
                      }}
                      onDoubleClick={() => {
                        setWindowState("open");
                        navigate(firstHref);
                      }}
                      className={cn(
                        "flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap border",
                        isGroupActive || isOpen
                          ? "bg-violet-600/25 text-white border-violet-500/45 shadow-sm shadow-violet-900/40"
                          : "bg-transparent text-muted-foreground hover:text-white hover:bg-white/5 border-transparent",
                      )}
                    >
                      <GroupIcon className={cn("w-3.5 h-3.5 shrink-0", group.color)} />
                      <span>{group.label}</span>
                      <ChevronDown
                        className={cn(
                          "w-3 h-3 opacity-60 transition-transform duration-150",
                          isOpen && "rotate-180 opacity-100",
                        )}
                      />
                    </button>

                    {/* Painel Dropdown automático no Hover */}
                    {isOpen && (
                      <div
                        onMouseEnter={() => openMenuHover(group.label)}
                        onMouseLeave={scheduleCloseMenu}
                        className="fixed sm:absolute left-2 sm:left-0 top-[56px] sm:top-full sm:pt-1.5 z-50 w-[min(92vw,260px)] sm:w-64"
                      >
                        <div className="rounded-2xl bg-[#130728]/98 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/70 p-2 space-y-1">
                          <div className="px-2.5 py-1.5 flex items-center gap-2 border-b border-white/10 mb-1">
                            <GroupIcon className={cn("w-3.5 h-3.5", group.color)} />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                              {group.label}
                            </span>
                          </div>
                          {group.items.map((item) => {
                            const active = location === item.href || location.startsWith(`${item.href}/`);
                            const locked = isLocked(item.href) && !isUnlocked(item.href);
                            return (
                              <Link
                                key={item.href}
                                href={item.href}
                                onClick={(e) => handleLockedNavClick(e, item.href)}
                              >
                                <div
                                  className={cn(
                                    "flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer",
                                    active
                                      ? "bg-violet-600/30 text-white border border-violet-500/40"
                                      : "text-white/80 hover:text-white hover:bg-white/10 border border-transparent",
                                  )}
                                >
                                  {locked ? (
                                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  ) : (
                                    <item.icon className={cn("w-3.5 h-3.5 shrink-0", active ? "text-violet-300" : "text-muted-foreground")} />
                                  )}
                                  <span className="truncate flex-1">{item.name}</span>
                                  {locked && <span className="text-[10px] text-amber-400 font-semibold">PIN</span>}
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Aba/Badge de Destaque: Yuki Coin + Saldo do Usuário + Submenu no Hover */}
              <div
                className="relative shrink-0 ml-0.5"
                onMouseEnter={() => openMenuHover("__yuki_coin__")}
                onMouseLeave={scheduleCloseMenu}
              >
                <button
                  type="button"
                  onClick={() => {
                    setHoveredMenu(null);
                    setWindowState("open");
                    navigate("/yuki-coin");
                  }}
                  className={cn(
                    "relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap border",
                    location.startsWith("/yuki-coin") || hoveredMenu === "__yuki_coin__"
                      ? "bg-amber-500/25 text-amber-200 border-amber-400/60 shadow-md shadow-amber-900/40"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25",
                  )}
                  title="Seu saldo de Yuki Coins — clique para abrir a Loja ou passe o mouse para Missões"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{(yukiMe?.balance ?? 0).toLocaleString("pt-BR")} YC</span>
                  {(yukiMe?.unclaimedCount ?? 0) > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-extrabold leading-none">
                      +{yukiMe?.unclaimedCount}
                    </span>
                  )}
                </button>

                {hoveredMenu === "__yuki_coin__" && (
                  <div
                    onMouseEnter={() => openMenuHover("__yuki_coin__")}
                    onMouseLeave={scheduleCloseMenu}
                    className="fixed sm:absolute right-2 sm:left-0 top-[56px] sm:top-full sm:pt-1.5 z-50 w-64"
                  >
                    <div className="rounded-2xl bg-[#16092e]/98 backdrop-blur-2xl border border-amber-500/30 shadow-2xl shadow-black/70 p-3 space-y-2.5">
                      <div className="flex items-center justify-between pb-2 border-b border-white/10">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-amber-200/70 font-semibold">
                            Seu Saldo Yuki Coin
                          </p>
                          <p className="text-lg font-display font-bold text-amber-300">
                            {(yukiMe?.balance ?? 0).toLocaleString("pt-BR")} YC
                          </p>
                        </div>
                        <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
                          <Coins className="w-5 h-5 text-amber-400" />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setHoveredMenu(null);
                          setWindowState("open");
                          navigate("/yuki-coin");
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-200 transition-colors"
                      >
                        <Store className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="flex-1 text-left">Loja Yuki Coin (Resgatar)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openProfileAt("missoes")}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors"
                      >
                        <Trophy className="w-4 h-4 text-violet-400 shrink-0" />
                        <span className="flex-1 text-left">Missões no Perfil</span>
                        {(yukiMe?.unclaimedCount ?? 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-bold">
                            {yukiMe?.unclaimedCount} pronta(s)
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Direita: Perfil do Negócio (Geral/Varejo/Oficina), Busca, Alertas, Sistema e Perfil */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Seletor compacto de Perfil do Negócio */}
            <div
              className="hidden lg:flex items-center gap-0.5 bg-black/40 p-0.5 rounded-xl border border-white/10"
              title="Perfil do Negócio"
            >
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
                      "px-2 py-1 rounded-lg text-[11px] font-semibold transition-all",
                      active
                        ? "bg-primary/30 text-violet-100 border border-primary/45"
                        : "text-muted-foreground hover:text-white border border-transparent",
                    )}
                  >
                    {profile.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Busca rápida Ctrl+K */}
            <button
              type="button"
              onClick={() => setShowQuickSearch(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-muted-foreground hover:text-white transition-colors"
              title="Busca rápida (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5 text-violet-400" />
              <kbd className="hidden md:inline-flex text-[10px] font-mono text-violet-300">Ctrl K</kbd>
            </button>

            <AlertsBell />

            {/* Menu Sistema & Configurações no Hover */}
            <div
              className="relative"
              onMouseEnter={() => openMenuHover("__system__")}
              onMouseLeave={scheduleCloseMenu}
            >
              <button
                type="button"
                onClick={() => setHoveredMenu(hoveredMenu === "__system__" ? null : "__system__")}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors",
                  hoveredMenu === "__system__"
                    ? "bg-white/15 border-white/25 text-white"
                    : "bg-white/5 border-white/10 text-muted-foreground hover:text-white",
                )}
                title="Configurações, Caixa e Sistema"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sistema</span>
              </button>

              {hoveredMenu === "__system__" && (
                <div
                  onMouseEnter={() => openMenuHover("__system__")}
                  onMouseLeave={scheduleCloseMenu}
                  className="fixed sm:absolute right-2 sm:right-0 top-[56px] sm:top-full sm:pt-1.5 z-50 w-72"
                >
                  <div className="rounded-2xl bg-[#130728]/98 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/70 p-3 space-y-2.5 max-h-[80vh] overflow-y-auto">
                    {/* Caixa */}
                    <div
                      className={cn(
                        "flex items-center gap-2.5 px-3 py-2 rounded-xl border",
                        balance >= 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-destructive/10 border-destructive/30",
                      )}
                    >
                      <Wallet className={cn("w-4 h-4 shrink-0", balance >= 0 ? "text-emerald-400" : "text-destructive")} />
                      <div className="min-w-0">
                        <p className="text-[10px] text-muted-foreground leading-none">Saldo de Caixa</p>
                        <p className={cn("text-sm font-bold", balance >= 0 ? "text-emerald-400" : "text-destructive")}>
                          {formatCurrency(balance)}
                        </p>
                      </div>
                    </div>

                    {/* Perfil do Negócio (visível em telas menores) */}
                    <div className="lg:hidden space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                              onClick={() => {
                                if (!active) updateBusinessProfile.mutate(profile.id);
                              }}
                              className={cn(
                                "py-1 px-1.5 rounded-lg text-[11px] font-semibold transition-all",
                                active
                                  ? "bg-primary/25 text-violet-200 border border-primary/40"
                                  : "text-muted-foreground hover:text-white",
                              )}
                            >
                              {profile.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <CurrencyWidget />

                    {/* Links de Configuração */}
                    <div className="border-t border-white/10 pt-2 space-y-0.5">
                      {CONFIG_NAV.filter((item) => isVisible(item.href)).map((item) => {
                        const active = location === item.href || location.startsWith(`${item.href}/`);
                        const locked = isLocked(item.href) && !isUnlocked(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={(e) => handleLockedNavClick(e, item.href)}
                          >
                            <div
                              className={cn(
                                "flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer",
                                active
                                  ? "bg-violet-600/30 text-white"
                                  : "text-white/80 hover:text-white hover:bg-white/10",
                              )}
                            >
                              {locked ? (
                                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              ) : (
                                <item.icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              )}
                              <span className="flex-1 truncate">{item.name}</span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>

                    {/* Ações rápidas */}
                    <div className="border-t border-white/10 pt-2 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setHoveredMenu(null);
                          setShowCustom(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Palette className="w-3.5 h-3.5 text-violet-400" />
                        <span>Personalizar Aparência</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHoveredMenu(null);
                          setShowFeedback(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5 text-violet-400" />
                        <span>Sua Opinião</span>
                      </button>
                      <a
                        href="https://chat.whatsapp.com/ILLfbFvwwqn98FTMiu3o7S?s=cl&p=a&mlu=1"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white/80 hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Suporte WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={logout}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-500/15 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sair</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Botão Meu Perfil (abre Perfil + aba Missões) */}
            <button
              type="button"
              onClick={() => openProfileAt("perfil")}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
              title="Meu Perfil & Missões"
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center overflow-hidden shrink-0">
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  <UserIcon className="w-3.5 h-3.5 text-white" />
                )}
              </div>
              <span className="hidden md:inline text-xs font-semibold text-white max-w-[110px] truncate">
                {displayName.split(" ")[0]}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ── JANELA FLUTUANTE ESTILO WINDOWS NO CENTRO ── */}
      <FloatingWindow
        title={activeRouteMeta.title}
        subtitle={activeRouteMeta.subtitle}
        icon={activeRouteMeta.icon}
        badge={activeProfileLabel}
        state={windowState}
        onStateChange={setWindowState}
      >
        {children}
      </FloatingWindow>

      {/* Modal: Personalizar Aparência */}
      <ModalPortal open={showCustom} onClose={() => setShowCustom(false)}>
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#13062a] border border-white/15 rounded-2xl shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-primary" />
                <span className="font-bold text-sm text-white">Personalizar Aparência</span>
              </div>
              <button onClick={() => setShowCustom(false)} className="text-muted-foreground hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" /> Brilho
                </span>
                <span className="font-bold text-white">{settings.brightness}%</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => update({ brightness: Math.max(60, settings.brightness - 10) })}
                  className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-white"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={60}
                  max={130}
                  step={5}
                  value={settings.brightness}
                  onChange={(e) => update({ brightness: Number(e.target.value) })}
                  className="flex-1 accent-primary h-1.5 cursor-pointer"
                />
                <button
                  onClick={() => update({ brightness: Math.min(130, settings.brightness + 10) })}
                  className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-muted-foreground hover:text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              {[
                { key: "lightMode" as const, icon: settings.lightMode ? Sun : Moon, label: "Modo Claro" },
                { key: "highContrast" as const, icon: Contrast, label: "Alto Contraste" },
                { key: "largeText" as const, icon: Type, label: "Texto Grande" },
                { key: "showLightning" as const, icon: Zap, label: "Raios no Fundo" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => update({ [opt.key]: !settings[opt.key] })}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <opt.icon className="w-4 h-4 text-primary" />
                    {opt.label}
                  </span>
                  <span className={cn("w-9 h-5 rounded-full transition-colors flex items-center px-0.5", settings[opt.key] ? "bg-primary justify-end" : "bg-white/15 justify-start")}>
                    <span className="w-4 h-4 rounded-full bg-white shadow" />
                  </span>
                </button>
              ))}
            </div>

            <div className="border-t border-white/10 pt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => wallpaperInputRef.current?.click()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white"
              >
                <ImageIcon className="w-3.5 h-3.5" /> Papel de Parede
              </button>
              {wallpaper && (
                <button
                  type="button"
                  onClick={clearWallpaper}
                  className="p-2 rounded-xl bg-destructive/15 hover:bg-destructive/25 text-destructive"
                  title="Remover papel de parede"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={resetSettings}
              className="w-full py-2 text-xs text-muted-foreground hover:text-white transition-colors"
            >
              Restaurar padrões
            </button>
          </div>
        </div>
      </ModalPortal>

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
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, ""));
                  setPinError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && verifyPin()}
                placeholder="PIN (4-8 dígitos)"
                className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-xl tracking-[0.5em] font-mono outline-none focus:border-amber-500/50"
                autoFocus
              />
              {pinError && <p className="text-xs text-red-400 text-center">{pinError}</p>}
              <button
                onClick={verifyPin}
                disabled={pinInput.length < 4 || pinVerifying}
                className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                {pinVerifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Verificando...
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" /> Entrar
                  </>
                )}
              </button>
              <button
                onClick={() => setPinModal({ open: false, targetHref: "" })}
                className="w-full text-xs text-muted-foreground hover:text-white transition-colors py-1"
              >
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
        initialTab={profileTab}
      />
      {!onboardingDone && userId && (
        <AuroraOnboarding userId={userId} onComplete={() => setOnboardingDone(true)} />
      )}
    </div>
  );
}
