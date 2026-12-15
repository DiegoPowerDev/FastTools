import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[60px] w-full rounded-[3px] border border-input bg-black/35 px-3 py-2 font-mono text-base shadow-sm transition-[border-color,box-shadow] duration-200 placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--ft-text)] focus-visible:shadow-[0_0_14px_-4px_var(--ft-text)] md:text-sm",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
