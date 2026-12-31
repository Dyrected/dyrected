import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';
import { ExternalLink, Smartphone, Monitor, RotateCcw, MousePointer2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { usePreviewFrame } from './use-preview-frame';

interface LivePreviewPaneProps {
  previewUrl: string;
  /** Where "open in a new tab" goes, when it differs from the framed URL. */
  openUrl?: string;
  data: any;
  mode?: 'postMessage' | 'token';
  /** Preview target scope. Defaults to `'collection'` for backwards compatibility. */
  scope?: 'collection' | 'global';
  /** Collection slug, required to mint a preview token in `token` mode. */
  collectionSlug?: string;
  /** Global slug when previewing a global (`scope: 'global'`). */
  globalSlug?: string;
  /** Current document id (omitted for new/unsaved documents). */
  documentId?: string;
  onFieldFocus?: (path: string) => void;
}

export function LivePreviewPane({ previewUrl, openUrl, data, mode = 'postMessage', scope = 'collection', collectionSlug, globalSlug, documentId, onFieldFocus }: LivePreviewPaneProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState(0.75);
  const [editMode, setEditMode] = useState(true);
  const effectiveMode = scope === 'global' ? 'postMessage' : mode;
  const targetSlug = scope === 'global' ? globalSlug : collectionSlug;
  const { iframeSrc, isReady, setIsReady, tokenError } = usePreviewFrame(iframeRef, {
    previewUrl, data, mode: effectiveMode, scope, collectionSlug, globalSlug, documentId, onFieldFocus,
  });

  // Notify iframe when edit mode changes
  useEffect(() => {
    if (!isReady) return;
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: editMode ? 'dyrected-enter-edit-mode' : 'dyrected-exit-edit-mode',
        ...(targetSlug ? { scope, slug: targetSlug } : {}),
      },
      '*'
    );
  }, [editMode, isReady, scope, targetSlug]);

  const reload = () => {
    if (iframeRef.current) {
      iframeRef.current.src = 'about:blank';
      iframeRef.current.src = iframeSrc;
      setIsReady(false);
      // Keep edit mode on across reloads — it re-arms once the iframe is ready.
    }
  };

  return (
    <div className="dy-flex dy-flex-col dy-h-full dy-bg-muted/20 dy-border lg:dy-border-0 dy-border-border/60">
      <div className="dy-flex dy-flex-wrap dy-items-center dy-justify-between dy-gap-2 dy-px-3 sm:dy-px-4 dy-py-2 dy-bg-background dy-border-b dy-border-border/40">
        <div className="dy-flex dy-flex-wrap dy-items-center dy-gap-1.5 sm:dy-gap-2 dy-min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className={`dy-h-8 dy-w-8 ${viewMode === 'desktop' ? 'dy-bg-muted' : ''}`}
            onClick={() => setViewMode('desktop')}
            aria-label="Desktop width"
            aria-pressed={viewMode === 'desktop'}
            title="Desktop width"
          >
            <Monitor className="dy-h-4 dy-w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={`dy-h-8 dy-w-8 ${viewMode === 'mobile' ? 'dy-bg-muted' : ''}`}
            onClick={() => setViewMode('mobile')}
            aria-label="Phone width"
            aria-pressed={viewMode === 'mobile'}
            title="Phone width"
          >
            <Smartphone className="dy-h-4 dy-w-4" />
          </Button>

          {viewMode === 'desktop' && (
            <div className="dy-flex dy-items-center dy-gap-1 dy-ml-2 dy-pl-2 dy-border-l dy-border-border/40">
              <span className="dy-hidden sm:dy-inline dy-text-[10px] dy-font-bold dy-text-muted-foreground/50 dy-uppercase dy-tracking-wider dy-mr-1">Zoom</span>
              {[0.50, 0.75, 1.0].map((z) => (
                <Button
                  key={z}
                  variant="ghost"
                  size="sm"
                  className={`dy-h-7 dy-px-2 dy-text-[10px] dy-font-medium ${zoom === z ? 'dy-bg-primary/10 dy-text-primary' : 'dy-text-muted-foreground/60'}`}
                  onClick={() => setZoom(z)}
                >
                  {Math.round(z * 100)}%
                </Button>
              ))}
            </div>
          )}

          {/* Edit Mode toggle — enables click-to-edit in the preview iframe */}
          <div className="dy-ml-2 dy-pl-2 dy-border-l dy-border-border/40">
            <Button
              variant="ghost"
              size="sm"
              title={editMode ? 'Exit Edit Mode' : 'Enter Edit Mode — click elements to focus fields'}
              aria-label={editMode ? 'Exit Edit Mode' : 'Enter Edit Mode'}
              aria-pressed={editMode}
              className={cn(
                'dy-h-7 dy-gap-1.5 dy-px-2 dy-text-[11px] dy-font-semibold dy-transition-all',
                editMode
                  ? 'dy-bg-primary dy-text-primary-foreground hover:dy-bg-primary/90'
                  : 'dy-text-muted-foreground/60 hover:dy-text-foreground'
              )}
              onClick={() => setEditMode(v => !v)}
            >
              <MousePointer2 className="dy-h-3.5 dy-w-3.5" />
              <span className='sm:dy-hidden'> {editMode ? 'Editing' : 'Edit'}</span>
            </Button>
          </div>
        </div>

        <div className="dy-flex dy-items-center dy-gap-2">
          {effectiveMode === 'token' && tokenError && (
            <span
              className="dy-text-[11px] dy-font-medium dy-text-destructive dy-truncate dy-max-w-[220px]"
              title={tokenError}
            >
              Preview token failed
            </span>
          )}
          <Button variant="ghost" size="icon" className="dy-h-8 dy-w-8" onClick={reload} aria-label="Reload preview" title="Reload preview">
            <RotateCcw className="dy-h-3.5 dy-w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="dy-h-8 dy-w-8" asChild>
            <a href={openUrl ?? previewUrl} target="_blank" rel="noreferrer" aria-label="Open preview in a new tab" title="Open preview in a new tab">
              <ExternalLink className="dy-h-3.5 dy-w-3.5" />
            </a>
          </Button>
        </div>
      </div>

      <div className="dy-flex-1 dy-min-h-0 dy-flex dy-items-center dy-justify-center dy-p-0 dy-overflow-hidden dy-bg-muted/5">
        <div
          className={`dy-bg-background dy-shadow-[0_20px_50px_rgba(0,0,0,0.1)] dy-transition-all dy-duration-500 dy-overflow-hidden dy-border dy-border-border/40 ${viewMode === 'mobile' ? 'dy-w-[375px] dy-max-w-full dy-h-[667px] dy-max-h-full' : 'dy-w-full dy-h-full'
            }`}
        >
          <iframe
            ref={iframeRef}
            src={iframeSrc}
            className={cn(
              'dy-border-none dy-transition-transform dy-duration-300',
              editMode && 'dy-cursor-crosshair'
            )}
            style={viewMode === 'desktop' ? {
              width: `${100 / zoom}%`,
              height: `${100 / zoom}%`,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
            } : {
              width: '100%',
              height: '100%',
            }}
            title="Live Preview"
          />
        </div>
      </div>
    </div>
  );
}
