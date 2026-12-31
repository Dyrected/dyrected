import { Copy } from "lucide-react"
import { toast } from "sonner"

import { Button } from "../../components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs"
import type { ConnectSnippet } from "./snippets"

async function copy(text: string, message = "Snippet copied") {
  await navigator.clipboard.writeText(text)
  toast.success(message)
}

/** One tab per AI tool, each with where its snippet goes and a copy button. */
export function ConnectTabs({ snippets }: { snippets: ConnectSnippet[] }) {
  return (
    <Tabs defaultValue={snippets[0]!.id} className="dy-min-w-0">
      <TabsList className="dy-h-auto dy-flex-wrap dy-justify-start">
        {snippets.map((snippet) => (
          <TabsTrigger key={snippet.id} value={snippet.id} className="dy-text-xs">{snippet.label}</TabsTrigger>
        ))}
      </TabsList>
      {snippets.map((snippet) => (
        <TabsContent key={snippet.id} value={snippet.id} className="dy-space-y-2">
          {snippet.where && <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">{snippet.where}</p>}
          {snippet.steps && (
            <ol className="dy-m-0 dy-list-decimal dy-space-y-1 dy-pl-4 dy-text-xs dy-text-muted-foreground">
              {snippet.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
          <pre className="dy-m-0 dy-whitespace-pre-wrap dy-break-all dy-rounded-md dy-bg-muted dy-p-3 dy-text-xs">{snippet.code}</pre>
          <div className="dy-flex dy-flex-wrap dy-gap-2">
            <Button type="button" variant="outline" size="sm" className="dy-gap-2" onClick={() => void copy(snippet.code)}>
              <Copy className="dy-h-3.5 dy-w-3.5" />
              Copy
            </Button>
            {snippet.prompt && (
              <Button type="button" variant="outline" size="sm" className="dy-gap-2" onClick={() => void copy(snippet.prompt!, "Prompt copied. Paste it into your tool.")}>
                <Copy className="dy-h-3.5 dy-w-3.5" />
                Copy prompt
              </Button>
            )}
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}
