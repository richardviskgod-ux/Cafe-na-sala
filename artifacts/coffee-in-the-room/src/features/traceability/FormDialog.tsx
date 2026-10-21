import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Runner } from "./lib";
import { ErrorNote } from "./ui";

export function FormDialog({ title, description, runner, onClose, onSubmit, disabled, submitLabel, children }: {
  title: string; description?: string; runner: Runner; onClose: () => void; onSubmit: () => void;
  disabled?: boolean; submitLabel: string; children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && !runner.pending && onClose()}>
      <DialogContent className="bg-[#1a0a2e] border-white/10 max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-white">{title}</DialogTitle>
          {description && <p className="text-xs text-muted-foreground mt-1">{description}</p>}
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!disabled && !runner.pending) onSubmit(); }}>
          {children}
          {runner.error && <ErrorNote message={runner.error} />}
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" className="flex-1 border-white/10" onClick={onClose} disabled={runner.pending}>Cancelar</Button>
            <Button type="submit" className="flex-1" disabled={disabled || runner.pending} data-testid="button-form-submit">
              {runner.pending ? "Salvando..." : submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
