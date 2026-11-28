import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-primary/25 bg-primary/10 text-primary',
        secondary: 'border-secondary/30 bg-secondary/10 text-secondary',
        success: 'border-success/25 bg-success/10 text-success',
        warning: 'border-warning/30 bg-warning/10 text-warning',
        destructive: 'border-destructive/25 bg-destructive/10 text-destructive',
        outline: 'border-border bg-background/60 text-muted-foreground',
        muted: 'border-border/60 bg-muted text-muted-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

const statusVariant: Record<string, BadgeProps['variant']> = {
  APPROVED: 'success',
  ACTIVE: 'success',
  ACCEPTED: 'success',
  COMPLETED: 'success',
  DONE: 'success',
  PUBLISHED: 'success',
  OPEN: 'success',
  REGISTERED: 'success',
  PENDING: 'warning',
  UNDER_REVIEW: 'warning',
  WAITLISTED: 'warning',
  DRAFT: 'muted',
  PROPOSED: 'muted',
  READ: 'secondary',
  IN_PROGRESS: 'secondary',
  IN_REVIEW: 'secondary',
  RECRUITING: 'secondary',
  SUSPENDED: 'destructive',
  REJECTED: 'destructive',
  CANCELLED: 'destructive',
  ARCHIVED: 'outline',
  CLOSED: 'outline',
  RESOLVED: 'secondary',
  DISMISSED: 'outline',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge variant={statusVariant[status] ?? 'outline'}>
      {label ?? status.replaceAll('_', ' ')}
    </Badge>
  );
}
