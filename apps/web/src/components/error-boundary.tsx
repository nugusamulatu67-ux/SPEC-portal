import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error', error, info.componentStack);
  }

  override render() {
    if (this.state.failed) {
      return (
        <main className="grid min-h-screen place-items-center bg-background px-6">
          <div className="surface max-w-lg p-8 text-center">
            <AlertTriangle className="mx-auto mb-5 size-10 text-destructive" />
            <h1 className="font-display text-2xl font-bold">This page could not be displayed</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              An unexpected error occurred. Your account and saved data have not been changed.
            </p>
            <Button className="mt-6" onClick={() => window.location.reload()}>
              <RefreshCw className="size-4" /> Reload the page
            </Button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
