import { customFetch } from "@workspace/api-client-react";
import { useState, useEffect, useRef } from "react";
import { X, Camera, Edit2, Save, Star, Trophy, Loader2, Upload } from "lucide-react";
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
}

export function ProfileModal({ open, onClose, userName, userAvatar }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editName, setEditName] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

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
      toast({ title: "Nome atualizado!" });
    } catch { toast({ title: "Erro ao salvar nome", variant: "destructive" }); }
    setSaving(false);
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
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={onClose}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="relative z-10 w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#13062a] border border-white/10 rounded-3xl shadow-2xl"
            >
            {/* Header gradient */}
            <div className="h-24 bg-gradient-to-br from-primary/40 to-accent/30 relative">
              <button onClick={onClose} className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/30 flex items-center justify-center text-white/60 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Avatar */}
            <div className="flex flex-col items-center -mt-12 px-6 pb-6">
              <div className="relative mb-4">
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
                <div className="flex gap-2 items-center w-full mb-1">
                  <Input
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") handleSaveName(); if (e.key === "Escape") setEditing(false); }}
                    className="text-center font-bold text-lg h-10 flex-1"
                    autoFocus
                  />
                  <Button size="icon" onClick={handleSaveName} disabled={saving} className="h-10 w-10 shrink-0">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-xl font-bold text-white">{displayName}</h2>
                  <button onClick={() => setEditing(true)} className="text-muted-foreground hover:text-white transition-colors">
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              {loading && <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin my-2" />}

              {/* Level & Points */}
              {level && profile && (
                <div className="w-full mt-4 space-y-3">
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

                  {/* Progress bar */}
                  <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, level.bar)}%` }}
                      transition={{ duration: 1, ease: "easeOut" }}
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

                  {/* How to earn points */}
                  <div className="bg-white/5 rounded-2xl p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-white/60 mb-2">Como ganhar pontos</p>
                    {[
                      { emoji: "🛒", label: "Registrar uma venda", pts: "+10 pts" },
                      { emoji: "🔧", label: "Concluir uma OS", pts: "+5 pts" },
                    ].map(item => (
                      <div key={item.label} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{item.emoji}</span>
                          <span className="text-xs text-white/70">{item.label}</span>
                        </div>
                        <span className="text-xs font-bold text-primary">{item.pts}</span>
                      </div>
                    ))}
                  </div>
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
