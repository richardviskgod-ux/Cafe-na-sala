import React from "react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";

interface GuardOptions {
  title: string;
  description: string;
  navigateTo: string;
  actionLabel?: string;
}

export function useConfigGuard() {
  const [, navigate] = useLocation();
  const { toast } = useToast();

  function guard(ok: boolean, opts: GuardOptions): boolean {
    if (ok) return true;
    toast({
      variant: "destructive",
      title: opts.title,
      description: opts.description,
      action: (
        <ToastAction
          altText={opts.actionLabel ?? "Configurar"}
          onClick={() => navigate(opts.navigateTo)}
        >
          {opts.actionLabel ?? "Configurar →"}
        </ToastAction>
      ),
    });
    return false;
  }

  return { guard };
}
