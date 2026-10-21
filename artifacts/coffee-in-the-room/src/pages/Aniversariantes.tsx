import { customFetch } from "@workspace/api-client-react";
import { useMemo } from "react";
import { DashboardLayout } from "./DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { Gift, Phone, Calendar, Star, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const r = await customFetch(`${BASE}${path}`, { ...({ credentials: "include" }), responseType: "response" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

interface Client {
  id: number; name: string; phone: string | null; email: string | null;
  birthdate: string | null; totalPurchases?: number;
}

function getBirthInfo(birthdate: string) {
  const today = new Date();
  const bday = new Date(birthdate + "T12:00:00");
  const thisYear = new Date(today.getFullYear(), bday.getMonth(), bday.getDate());
  const diff = thisYear.getTime() - today.getTime();
  const days = Math.round(diff / (1000 * 60 * 60 * 24));
  const age = today.getFullYear() - bday.getFullYear() +
    (today.getMonth() > bday.getMonth() || (today.getMonth() === bday.getMonth() && today.getDate() >= bday.getDate()) ? 0 : -1);
  return { days, age, date: bday };
}

export default function Aniversariantes() {
  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ["clients"],
    queryFn: () => apiFetch("/api/clients"),
  });

  const { today, next7, next30, past7 } = useMemo(() => {
    const withBirth = (clients as Client[]).filter(c => c.birthdate);
    const today: (Client & { days: number; age: number })[] = [];
    const next7: (Client & { days: number; age: number })[] = [];
    const next30: (Client & { days: number; age: number })[] = [];
    const past7: (Client & { days: number; age: number })[] = [];

    withBirth.forEach(c => {
      const info = getBirthInfo(c.birthdate!);
      const entry = { ...c, ...info };
      if (info.days === 0) today.push(entry);
      else if (info.days > 0 && info.days <= 7) next7.push(entry);
      else if (info.days > 7 && info.days <= 30) next30.push(entry);
      else if (info.days < 0 && info.days >= -7) past7.push(entry);
    });

    next7.sort((a, b) => a.days - b.days);
    next30.sort((a, b) => a.days - b.days);
    past7.sort((a, b) => b.days - a.days);
    return { today, next7, next30, past7 };
  }, [clients]);

  const allWithBirth = (clients as Client[]).filter(c => c.birthdate).length;

  const makeWALink = (phone: string | null, name: string, days: number) => {
    if (!phone) return null;
    const cleanPhone = phone.replace(/\D/g, "");
    const msg = days === 0
      ? `Olá ${name}! 🎂 Hoje é seu aniversário! Muitos parabéns! Temos uma surpresa especial para você. Aproveite seu dia!`
      : `Olá ${name}! 🎉 Seu aniversário está chegando! Prepare-se para uma surpresa especial da nossa parte.`;
    return `https://wa.me/55${cleanPhone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-display font-bold text-white flex items-center gap-3">
            <Gift className="w-8 h-8 text-pink-400" /> Aniversariantes
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Clientes que fazem aniversário — {allWithBirth} com data cadastrada de {(clients as any[]).length} total
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-3">
          {[
            { label: "Hoje", value: today.length, color: "text-pink-400", bg: "bg-pink-400/10 border-pink-400/20", icon: Gift },
            { label: "Próximos 7 dias", value: next7.length, color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/20", icon: Calendar },
            { label: "Próximos 30 dias", value: next30.length, color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/20", icon: Star },
            { label: "Últimos 7 dias", value: past7.length, color: "text-muted-foreground", bg: "bg-white/5 border-white/10", icon: Calendar },
          ].map(s => (
            <Card key={s.label} className={`border ${s.bg}`}>
              <CardContent className="p-3 flex items-center gap-2">
                <s.icon className={`w-6 h-6 ${s.color} shrink-0`} />
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Today */}
        {today.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Gift className="w-4 h-4 text-pink-400" /> 🎂 Aniversariantes Hoje!
            </h2>
            <div className="space-y-2">
              {today.map(c => <BirthdayCard key={c.id} client={c} accent="border-pink-400/30 bg-pink-500/5" waLink={makeWALink(c.phone, c.name, 0)} label="Hoje!" labelStyle="text-pink-400 bg-pink-400/10 border-pink-400/20" />)}
            </div>
          </div>
        )}

        {/* Next 7 */}
        {next7.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Calendar className="w-4 h-4 text-orange-400" /> Próximos 7 dias
            </h2>
            <div className="space-y-2">
              {next7.map(c => <BirthdayCard key={c.id} client={c} accent="border-orange-400/20 bg-orange-500/5" waLink={makeWALink(c.phone, c.name, c.days)} label={`Em ${c.days} dia${c.days > 1 ? "s" : ""}`} labelStyle="text-orange-400 bg-orange-400/10 border-orange-400/20" />)}
            </div>
          </div>
        )}

        {/* Next 30 */}
        {next30.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
              <Star className="w-4 h-4 text-yellow-400" /> Próximos 30 dias
            </h2>
            <div className="space-y-2">
              {next30.map(c => <BirthdayCard key={c.id} client={c} accent="border-yellow-400/20 bg-yellow-500/5" waLink={makeWALink(c.phone, c.name, c.days)} label={`Em ${c.days} dias`} labelStyle="text-yellow-400 bg-yellow-400/10 border-yellow-400/20" />)}
            </div>
          </div>
        )}

        {/* None */}
        {today.length === 0 && next7.length === 0 && next30.length === 0 && (
          <div className="py-12 text-center text-muted-foreground border border-dashed border-white/10 rounded-2xl">
            <Gift className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>Nenhum aniversariante nos próximos 30 dias.</p>
            <p className="text-xs mt-1">Cadastre datas de nascimento nos clientes para ver aqui.</p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function BirthdayCard({ client, accent, waLink, label, labelStyle }: {
  client: Client & { days: number; age: number };
  accent: string; waLink: string | null; label: string; labelStyle: string;
}) {
  return (
    <Card className={cn("border transition-all", accent)}>
      <CardContent className="p-4 flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
          <span className="text-lg font-bold text-white">{client.name.charAt(0).toUpperCase()}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold truncate">{client.name}</p>
          <p className="text-xs text-muted-foreground">
            {new Date(client.birthdate! + "T12:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}
            {" · "}{client.age} anos
          </p>
          {client.phone && (
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
              <Phone className="w-3 h-3" /> {client.phone}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={cn("text-xs px-2 py-1 rounded-full border font-medium", labelStyle)}>{label}</span>
          {waLink && (
            <a href={waLink} target="_blank" rel="noopener noreferrer"
              className="w-8 h-8 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center hover:bg-green-500/20 transition-colors">
              <MessageCircle className="w-4 h-4 text-green-400" />
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
