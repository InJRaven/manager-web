import { Component, ErrorInfo, ReactNode } from 'react';
import { Link } from 'react-router';
import { toAbsoluteUrl } from '@/lib/helpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface RouteErrorBoundaryProps {
  children: ReactNode;
}

interface RouteErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render errors of a routed page so the layout (sidebar/header) stays
 * usable and the error is shown in place instead of a blank screen.
 * The app uses a declarative <BrowserRouter>, where route `errorElement` is not
 * available, so this is a plain React error boundary. Key it by pathname so
 * navigating to another page resets it.
 */
export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page render error:', error, info.componentStack);
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <div className="mb-8">
          <img
            src={toAbsoluteUrl('/media/illustrations/20.svg')}
            className="dark:hidden max-h-[140px]"
            alt="image"
          />
          <img
            src={toAbsoluteUrl('/media/illustrations/20-dark.svg')}
            className="light:hidden max-h-[140px]"
            alt="image"
          />
        </div>

        <Badge variant="destructive" appearance="outline" className="mb-3">
          Lỗi hiển thị trang
        </Badge>

        <h3 className="text-2xl font-semibold text-mono mb-2">
          Trang này gặp lỗi khi hiển thị
        </h3>

        <div className="text-sm text-secondary-foreground mb-6 max-w-xl">
          Dữ liệu trả về có thể không đúng định dạng mong đợi. Vui lòng thử lại hoặc quay về
          trang chủ.
        </div>

        <pre className="mb-6 max-w-2xl w-full rounded bg-muted p-3 text-xs font-mono text-left whitespace-pre-wrap break-words">
          {error.message}
        </pre>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={this.reset}>
            Thử lại
          </Button>
          <Button asChild>
            <Link to="/" onClick={this.reset}>
              Về trang chủ
            </Link>
          </Button>
        </div>
      </div>
    );
  }
}
