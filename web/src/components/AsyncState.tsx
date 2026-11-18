import { AlertTriangle, LoaderCircle, RefreshCw } from 'lucide-react'

type AsyncStateKind = 'loading' | 'empty' | 'error' | 'stale'

interface AsyncStateProps {
  kind: AsyncStateKind
  message?: string
  onRetry?: () => void
}

export function AsyncState({ kind, message, onRetry }: AsyncStateProps) {
  if (kind === 'loading') {
    return (
      <div className="async-state" role="status">
        <LoaderCircle aria-hidden="true" className="spin" size={18} />
        <span>{message ?? '正在加载监测数据'}</span>
      </div>
    )
  }

  if (kind === 'empty') {
    return (
      <div className="async-state async-state-empty" role="status">
        <span>{message ?? '暂无传感器读数'}</span>
      </div>
    )
  }

  if (kind === 'error') {
    return (
      <div className="async-state async-state-error" role="alert">
        <AlertTriangle aria-hidden="true" size={18} />
        <span>{message ?? '监测数据加载失败'}</span>
        {onRetry && (
          <button aria-label="重试" onClick={onRetry} title="重试" type="button">
            <RefreshCw aria-hidden="true" size={16} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="async-state async-state-stale" role="status">
      <AlertTriangle aria-hidden="true" size={18} />
      <span>{message ?? '当前数据显示可能已过期'}</span>
      {onRetry && (
        <button aria-label="重试" onClick={onRetry} title="重试" type="button">
          <RefreshCw aria-hidden="true" size={16} />
        </button>
      )}
    </div>
  )
}
