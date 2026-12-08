import { customFetch } from "@workspace/api-client-react";
import { useState, useEffect, useRef } from "react";
import {
  X, Camera, Edit2, Save, Trophy, Loader2, Coins, CheckCircle2,
  Gift, Sparkles, Store, User as UserIcon, Package, Users, ShoppingCart, Receipt, Wrench,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { ModalPortal } from "@/components/ui/modal-portal";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Profile {
  userId: string;
  displayName: string | null;
  avatarUrl: string | null;
  points: number;
  memberSince: string | null;
}

interface UserMission {
  key: string;
  title: string;
  description: string;
  icon: string;
  rewardCoins: number;
  target: number;
  current: number;
  completed: boolean;
  claimed: boolean;
  claimedAt: string | null;
}

interface YukiCoinMe {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  isPlatformOwner: boolean;
  unclaimedCount: number;
  missions: UserMission[];
}

function getMissionIcon(icon: string) {
  switch (icon) {
    case "user": return UserIcon;
    case "package": return Package;
    case "users": return Users;
    case "shopping": return ShoppingCart;
    case "trophy": return Trophy;
    case "receipt": return Receipt;
    case "wrench": return Wrench;
    default: return Gift;
  }
}

function formatTimeOfUse(memberSince: string | null): string {
  if (!memberSince) return "Recém chegou!";
  const since = new Date(memberSince);
  const now = new Date();
  const diffMs = now.getTime() - since.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);
  if (diffDays === 0) return "Começou hoje!";
  if (diffDays === 1) return "1 dia de uso";
  if (diffDays < 30) return `${diffDays} dias de uso`;
  if (diffMonths === 1) return "1 mês de uso";
  if (diffMonths < 12) return `${diffMonths} meses de uso`;
  if (diffYears === 1) return "1 ano de uso";
  return `${diffYears} anos de uso`;
}

function getLevel(points: number) {
  if (points >= 1000) return { label: "Lenda", emoji: "🏆", color: "text-yellow-400", next: null, bar: 100 };
  if (points >= 500) return { label: "Expert", emoji: "💎", color: "text-cyan-400", next: 1000, bar: ((points - 500) / 500) * 100 };
  if (points >= 300) return { label: "Empresário", emoji: "⭐", color: "text-purple-400", next: 500, bar: ((points - 300) / 200) * 100 };
  if (points >= 150) return { label: "Barista", emoji: "🔥", color: "text-orange-400", next: 300, bar: ((points - 150) / 150) * 100 };
  if (points >= 50) return { label: "Aprendiz", emoji: "🌱", color: "text-green-400", next: 150, bar: ((points - 50) / 100) * 100 };
  return { label: "Iniciante", emoji: "☕", color: "text-muted-foreground", next: 50, bar: (points / 50) * 100 };
}

function resizeImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const SIZE = 200;
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext("2d")!;
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, SIZE, SIZE);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.src = url;
  });
}

interface Props {
  open: boolean;
  onClose: () => void;
  userName: string;
  userAvatar?: string;
  initialTab?: "perfil" | "missoes";
}

export function ProfileModal({ open, onClose, userName, userAvatar, initialTab = "perfil" }: Props) {
  const [activeTab, setActiveTab] = useState<"perfil" | "missoes">(initialTab);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editName, setEditName] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (open) setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    customFetch(`${BASE}/api/profile`, { ...({ credentials: "include" }), responseType: "response" })
      .then(r => r.json())
      .then(data => {
        setProfile(data);
        setEditName(data.displayName || userName);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  const { data: yukiMe, isLoading: loadingMissions } = useQuery<YukiCoinMe>({
    queryKey: ["yuki-coin-me"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/yuki-coin/me`, { credentials: "include" });
      if (!r.ok) throw new Error("Erro ao carregar missões");
      return r.json();
    },
    enabled: open,
  });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const base64 = await resizeImage(file);
      const res = await customFetch(`${BASE}/api/profile`, { ...({
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: base64, displayName: profile?.displayName }),
      }), responseType: "response" });
      const updated = await res.json();
      setProfile(updated);
      toast({ title: "Foto atualizada!" });
    } catch { toast({ title: "Erro ao salvar foto", variant: "destructive" }); }
    setSaving(false);
  };

  const handleSaveName = async () => {
    if (!editName.trim()) return;
    setSaving(true);
    try {
      const res = await customFetch(`${BASE}/api/profile`, { ...({
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: editName.trim(), avatarUrl: profile?.avatarUrl }),
      }), responseType: "response" });
      const updated = await res.json();
      setProfile(updated);
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["yuki-coin-me"] });
      toast({ title: "Nome atualizado!" });
    } catch { toast({ title: "Erro ao salvar nome", variant: "destructive" }); }
    setSaving(false);
  };

  const handleClaimMission = async (missionKey: string) => {
    setClaimingKey(missionKey);
    try {
      const res = await fetch(`${BASE}/api/yuki-coin/missions/${missionKey}/claim`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Não foi possível resgatar a missão", variant: "destructive" });
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["yuki-coin-me"] }),
        queryClient.invalidateQueries({ queryKey: ["yuki-coin-overview"] }),
      ]);
      toast({
        title: `+${json.rewardCoins} Yuki Coins recebidas!`,
        description: `Seu saldo atual agora é ${json.balance} YC.`,
      });
    } finally {
      setClaimingKey(null);
    }
  };

  const displayName = profile?.displayName || userName;
  const avatar = profile?.avatarUrl || userAvatar;
  const level = profile ? getLevel(profile.points) : null;
  const initials = displayName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();

  return (
    <ModalPortal open={open} onClose={onClose}>
      <AnimatePresence>
        {open && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
              onClick={onClose}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#13062a] border border-white/10 rounded-3xl shadow-2xl"
            >
              {/* Header gradient */}
              <div className="h-24 bg-gradient-to-br from-primary/40 via-violet-700/30 to-amber-500/20 relative">
                <button
                  onClick={onClose}
                  className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/35 flex items-center justify-center text-white/70 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Avatar & Tabs */}
              <div className="flex flex-col items-center -mt-12 px-6 pb-6">
                <div className="relative mb-3">
                  <div className="w-24 h-24 rounded-full border-4 border-[#13062a] overflow-hidden bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                    {avatar ? (
                      <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-2xl font-bold text-white">{initials}</span>
                    )}
                  </div>
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={saving}
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-lg hover:bg-primary/80 transition-colors"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 text-white animate-spin" /> : <Camera className="w-3.5 h-3.5 text-white" />}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                </div>

                {/* Name */}
                {editing ? (
                  <div className="flex gap-2 items-center w-full max-w-xs mb-2">
                    <Input
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") handleSaveName(); if (e.key === "Escape") setEditing(false); }}
                      className="text-center font-bold text-base h-9 flex-1"
                      autoFocus
                    />
                    <Button size="icon" onClick={handleSaveName} disabled={saving} className="h-9 w-9 shrink-0">
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mb-2">
                    <h2 className="text-xl font-bold text-white">{displayName}</h2>
                    <button onClick={() => setEditing(true)} className="text-muted-foreground hover:text-white transition-colors">
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Tabs: Perfil | Missões & Yuki Coin */}
                <div className="grid grid-cols-2 gap-1.5 w-full bg-black/35 p-1 rounded-2xl border border-white/10 mt-2 mb-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab("perfil")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all",
                      activeTab === "perfil"
                        ? "bg-primary/25 text-white border border-primary/40"
                        : "text-muted-foreground hover:text-white",
                    )}
                  >
                    <UserIcon className="w-3.5 h-3.5" /> Meu Perfil
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("missoes")}
                    className={cn(
                      "flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all relative",
                      activeTab === "missoes"
                        ? "bg-amber-500/20 text-amber-200 border border-amber-500/40"
                        : "text-muted-foreground hover:text-amber-200",
                    )}
                  >
                    <Coins className="w-3.5 h-3.5 text-amber-400" />
                    Missões & Yuki Coin
                    {(yukiMe?.unclaimedCount ?? 0) > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-bold leading-none">
                        {yukiMe?.unclaimedCount}
                      </span>
                    )}
                  </button>
                </div>

                {activeTab === "perfil" && (
                  <>
                    {loading && <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin my-2" />}

                    {/* Level & Points */}
                    {level && profile && (
                      <div className="w-full space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-2xl">{level.emoji}</span>
                            <div>
                              <p className={cn("font-bold text-sm", level.color)}>{level.label}</p>
                              <p className="text-xs text-muted-foreground">{profile.points} pontos</p>
                            </div>
                          </div>
                          {level.next && (
                            <div className="text-right">
                              <p className="text-xs text-muted-foreground">Próximo nível</p>
                              <p className="text-xs text-white font-medium">{level.next} pts</p>
                            </div>
                          )}
                        </div>

                        <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, level.bar)}%` }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                            className={cn("h-full rounded-full", level.color.replace("text-", "bg-"))}
                          />
                        </div>

                        {/* Time of use */}
                        <div className="flex items-center gap-3 bg-white/5 rounded-2xl px-4 py-3">
                          <span className="text-2xl">⏱️</span>
                          <div>
                            <p className="text-xs text-muted-foreground">Tempo de uso</p>
                            <p className="text-sm font-bold text-white">{formatTimeOfUse(profile.memberSince)}</p>
                          </div>
                          {profile.memberSince && (
                            <div className="ml-auto text-right">
                              <p className="text-xs text-muted-foreground">Membro desde</p>
                              <p className="text-xs text-white/60">
                                {new Date(profile.memberSince).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Yuki Coin quick card */}
                        <div className="flex items-center justify-between gap-3 bg-amber-500/10 border border-amber-500/25 rounded-2xl px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Coins className="w-5 h-5 text-amber-400" />
                            <div>
                              <p className="text-[11px] text-amber-200/80">Seu Saldo Yuki Coin</p>
                              <p className="text-base font-bold text-amber-300">
                                {(yukiMe?.balance ?? 0).toLocaleString("pt-BR")} YC
                              </p>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs border-amber-500/35 text-amber-200 hover:bg-amber-500/20"
                            onClick={() => setActiveTab("missoes")}
                          >
                            Ver Missões
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeTab === "missoes" && (
                  <div className="w-full space-y-3">
                    {/* Balance banner */}
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 to-violet-600/15 border border-amber-500/30">
                      <div>
                        <p className="text-[11px] text-amber-200/80 font-medium">Saldo Disponível</p>
                        <p className="text-2xl font-display font-bold text-amber-300 flex items-center gap-1.5">
                          <Coins className="w-5 h-5 text-amber-400" />
                          {(yukiMe?.balance ?? 0).toLocaleString("pt-BR")} YC
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Total ganho: {(yukiMe?.totalEarned ?? 0).toLocaleString("pt-BR")} YC
                        </p>
                      </div>
                      <Button
                        size="sm"
                        className="bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs shrink-0"
                        onClick={() => {
                          onClose();
                          navigate("/yuki-coin");
                        }}
                      >
                        <Store className="w-3.5 h-3.5 mr-1.5" />
                        Ir para Loja
                      </Button>
                    </div>

                    {loadingMissions ? (
                      <div className="py-8 flex justify-center">
                        <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {(yukiMe?.missions ?? []).map((m) => {
                          const MIcon = getMissionIcon(m.icon);
                          const pct = Math.min(100, Math.round((m.current / m.target) * 100));
                          return (
                            <div
                              key={m.key}
                              className={cn(
                                "p-3 rounded-2xl border transition-all",
                                m.claimed
                                  ? "bg-emerald-500/5 border-emerald-500/20 opacity-80"
                                  : m.completed
                                    ? "bg-amber-500/10 border-amber-500/35"
                                    : "bg-white/5 border-white/10",
                              )}
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <div className={cn(
                                    "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                                    m.claimed
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : m.completed
                                        ? "bg-amber-500/20 text-amber-300"
                                        : "bg-white/5 text-muted-foreground",
                                  )}>
                                    <MIcon className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-white leading-tight">{m.title}</p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{m.description}</p>
                                  </div>
                                </div>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0">
                                  +{m.rewardCoins} YC
                                </span>
                              </div>

                              <div className="mt-2.5 flex items-center justify-between gap-3">
                                <div className="flex-1 space-y-1">
                                  <div className="flex justify-between text-[10px] text-muted-foreground">
                                    <span>Progresso</span>
                                    <span className="font-semibold text-white/80">
                                      {m.current}/{m.target}
                                    </span>
                                  </div>
                                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                      className={cn(
                                        "h-full rounded-full transition-all",
                                        m.claimed ? "bg-emerald-400" : m.completed ? "bg-amber-400" : "bg-violet-400",
                                      )}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>

                                {m.claimed ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 shrink-0">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Resgatada
                                  </span>
                                ) : m.completed ? (
                                  <Button
                                    size="sm"
                                    disabled={claimingKey === m.key}
                                    onClick={() => handleClaimMission(m.key)}
                                    className="h-7 px-3 text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-black shrink-0"
                                  >
                                    {claimingKey === m.key ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <>
                                        <Sparkles className="w-3 h-3 mr-1" /> Resgatar
                                      </>
                                    )}
                                  </Button>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground shrink-0">Em progresso</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
