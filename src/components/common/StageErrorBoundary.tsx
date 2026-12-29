import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  resetKey: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class StageErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || '视图渲染发生异常',
    };
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error details are captured in boundary UI state for clean recovery
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="studio-shell flex h-full w-full flex-col items-center justify-center p-6 text-center">
          <div className="studio-card max-w-md rounded-3xl border p-6 shadow-xl">
            <AlertTriangle className="mx-auto h-9 w-9 text-[#C4654A]" />
            <h2 className="studio-text mt-3 font-serif text-lg font-bold">
              当前图形视图遇到异常
            </h2>
            <p className="studio-text-muted mt-1.5 text-xs leading-relaxed">
              {this.state.message}（常见原因：浏览器 WebGL 上下文重置或外部模型文件损坏）
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="studio-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重新初始化视图
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
