import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameMetadata, GameRecord, MetadataBatchResponse } from '../types.ts';

const BATCH_SIZE = 12;
const FLUSH_DEBOUNCE_MS = 100;

export function useMetadataLoader() {
  const [metadataMap, setMetadataMap] = useState<Record<string, GameMetadata>>({});
  const [igdbConfigured, setIgdbConfigured] = useState<boolean>(false);

  const requestedRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<Map<string, { id: string; title: string }>>(new Map());
  const timerRef = useRef<number | null>(null);
  const flushingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const drainQueue = useCallback(async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;

    try {
      while (mountedRef.current && queueRef.current.size > 0) {
        const batch: { id: string; title: string }[] = [];
        for (const [id, item] of queueRef.current.entries()) {
          batch.push(item);
          queueRef.current.delete(id);
          if (batch.length >= BATCH_SIZE) break;
        }

        try {
          const res = await fetch('/api/metadata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: batch }),
          });
          if (res.ok && mountedRef.current) {
            const json = (await res.json()) as MetadataBatchResponse;
            setIgdbConfigured(Boolean(json.igdbConfigured));
            setMetadataMap((prev) => ({ ...prev, ...json.results }));
          } else {
            for (const item of batch) {
              requestedRef.current.delete(item.id);
            }
          }
        } catch {
          for (const item of batch) {
            requestedRef.current.delete(item.id);
          }
          // Brief pause before continuing after a transient error
          await new Promise((r) => setTimeout(r, 350));
        }
      }
    } finally {
      flushingRef.current = false;
      // If new items arrived right as the loop exited, schedule one more drain cleanly
      if (mountedRef.current && queueRef.current.size > 0 && timerRef.current === null) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          void drainQueue();
        }, 60);
      }
    }
  }, []);

  const scheduleDrain = useCallback(() => {
    if (flushingRef.current || timerRef.current !== null) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void drainQueue();
    }, FLUSH_DEBOUNCE_MS);
  }, [drainQueue]);

  const requestMetadata = useCallback(
    (games: Pick<GameRecord, 'id' | 'title' | 'searchTitle'>[]) => {
      let added = false;
      for (const g of games) {
        if (requestedRef.current.has(g.id)) continue;
        requestedRef.current.add(g.id);
        queueRef.current.set(g.id, { id: g.id, title: g.title });
        added = true;
      }
      if (added) {
        scheduleDrain();
      }
    },
    [scheduleDrain]
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  return { metadataMap, requestMetadata, igdbConfigured, setIgdbConfigured };
}
