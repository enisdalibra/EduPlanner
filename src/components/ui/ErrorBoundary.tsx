import { Component, type ErrorInfo, type ReactNode } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"

interface Props {
  children?: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo)
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null })
  }

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback
      }

      return (
        <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xs">
          <div className="mb-4 flex size-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
          <h2 className="mb-2 font-heading text-lg font-semibold tracking-tight text-foreground">
            Something went wrong
          </h2>
          <p className="mb-6 max-w-md text-center text-sm text-muted-foreground">
            {this.state.error?.message ||
              "An unexpected error occurred in this component. Please try again or refresh the page."}
          </p>
          <Button onClick={this.handleRetry} variant="outline">
            <RefreshCw className="size-4" aria-hidden="true" />
            Try Again
          </Button>
        </div>
      )
    }

    return this.props.children
  }
}
