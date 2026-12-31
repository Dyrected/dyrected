import { Copy } from "lucide-react"
import { toast } from "sonner"

import { Button } from "../../components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs"
import type { ConnectSnippet } from "./snippets"

async function copy(text: string) {
  await navigator.clipboard.writeText(text)
  toast.success("Snippet copied")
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
          <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">{snippet.where}</p>
          <pre className="dy-m-0 dy-overflow-x-auto dy-rounded-md dy-bg-muted dy-p-3 dy-text-xs">{snippet.code}</pre>
          <Button type="button" variant="outline" size="sm" className="dy-gap-2" onClick={() => void copy(snippet.code)}>
            <Copy className="dy-h-3.5 dy-w-3.5" />
            Copy
          </Button>
        </TabsContent>
      ))}
    </Tabs>
  )
}
