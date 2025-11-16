import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { cn } from "@/lib/utils"

export const Sheet = DialogPrimitive.Root
export const SheetTrigger = DialogPrimitive.Trigger

export function SheetContent({ side = "left", className, children, ...props }: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { side?: "left" | "right" }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={cn("fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out")} />
      <DialogPrimitive.Content
        className={cn(
          "fixed z-50 bg-card border-l border-border/40 shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out",
          side === "left" ? "left-0 top-0 h-dvh w-[85vw] max-w-[320px] data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left" : "right-0 top-0 h-dvh w-[85vw] max-w-[320px] data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right",
          className
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

