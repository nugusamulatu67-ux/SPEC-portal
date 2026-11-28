import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function Pagination({
  page,
  totalPages,
  onPageChange,
  className,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, index) => index + 1).filter(
    (candidate) => candidate === 1 || candidate === totalPages || Math.abs(candidate - page) <= 2,
  );

  return (
    <nav
      className={cn('flex items-center justify-center gap-1.5', className)}
      aria-label="Pagination"
    >
      <Button
        variant="outline"
        size="icon"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" />
      </Button>
      {pages.map((candidate, index) => {
        const previous = pages[index - 1];
        return (
          <span key={candidate} className="flex items-center gap-1.5">
            {previous && candidate - previous > 1 && (
              <span className="px-1 text-muted-foreground">…</span>
            )}
            <Button
              variant={candidate === page ? 'default' : 'outline'}
              size="icon"
              className="h-9 w-9"
              onClick={() => onPageChange(candidate)}
              aria-current={candidate === page ? 'page' : undefined}
            >
              {candidate}
            </Button>
          </span>
        );
      })}
      <Button
        variant="outline"
        size="icon"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}
