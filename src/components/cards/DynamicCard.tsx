'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { A2uiSurface } from '@a2ui/react';
import { MessageProcessor, type ProcessableMessage } from '@a2ui/web_core';
import type { CueCardPayload } from '@/shared/types';
import { cueA2uiCatalog } from './CueA2uiCatalog';
import { FallbackCardRenderer } from './FallbackCardRenderer';

class A2uiErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export interface DynamicCardProps {
  card: CueCardPayload;
  onAction: (actionName: string, context: Record<string, unknown>) => void;
  disabled?: boolean;
}

export function DynamicCard({ card, onAction, disabled }: DynamicCardProps) {
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const [processorError, setProcessorError] = useState(false);

  const processor = useMemo(() => {
    setProcessorError(false);
    const p = new MessageProcessor(
      [cueA2uiCatalog],
      (action) => {
        onActionRef.current(action.name, action.context ?? {});
      },
      { version: 'v1.0' }
    );
    try {
      p.processMessages(card.messages as unknown as ProcessableMessage[]);
    } catch (err) {
      console.error('[A2UI] Failed to process card messages, using fallback:', err);
      setProcessorError(true);
    }
    return p;
  }, [card]);

  const [surfaces, setSurfaces] = useState(() => Array.from(processor.model.surfacesMap.values()));

  useEffect(() => {
    setSurfaces(Array.from(processor.model.surfacesMap.values()));
    const sync = () => setSurfaces(Array.from(processor.model.surfacesMap.values()));
    const s1 = processor.onSurfaceCreated(sync);
    const s2 = processor.onSurfaceDeleted(sync);
    return () => {
      s1.unsubscribe();
      s2.unsubscribe();
      processor.dispose();
    };
  }, [processor]);

  const fallback = <FallbackCardRenderer card={card} onAction={onAction} disabled={disabled} />;

  // Batch review uses interactive per-task checkboxes in FallbackCardRenderer
  if (card.cardType === 'batch_confirmation' || processorError || surfaces.length === 0) {
    return fallback;
  }

  return (
    <A2uiErrorBoundary fallback={fallback}>
      <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
        {surfaces.map((surface) => (
          <A2uiSurface key={surface.id} surface={surface} />
        ))}
      </div>
    </A2uiErrorBoundary>
  );
}
