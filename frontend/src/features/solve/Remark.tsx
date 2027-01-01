import { CircleAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

interface RemarkProps {
  title: string;
  /** Something failed, rather than something to know. */
  isFailure?: boolean;
  children: ReactNode;
  /** What can be done about it. */
  action?: ReactNode;
}

/** What must be known to read the results, beside them. */
export function Remark({ title, isFailure = false, children, action }: RemarkProps) {
  const Icon = isFailure ? CircleAlert : TriangleAlert;
  return (
    <div className="mt-3 flex items-start gap-1.5 select-text">
      <Icon size={16} aria-hidden className="mt-px shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5">{children}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
