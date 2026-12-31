import { MessageCircle } from "lucide-react"
import { Button } from "./ui/button"

/** The header form of "Ask my developer". Renders nothing when `admin.askDeveloper` is not set. */
export function AskDeveloperButton({ onAsk, className }: { onAsk: (() => void) | null; className?: string }) {
  if (!onAsk) return null
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onAsk}
      className={className ?? "dy-h-8 dy-gap-1.5 dy-text-xs"}
      aria-label="Ask my developer"
      title="Ask my developer"
    >
      <MessageCircle className="dy-h-3.5 dy-w-3.5" />
      <span className="dy-hidden sm:dy-inline">Ask my developer</span>
    </Button>
  )
}
