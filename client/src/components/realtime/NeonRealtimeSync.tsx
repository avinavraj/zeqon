import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createRealtimeClient,
  nodePostgresParsers,
  type SealedLiveQuery,
} from '@neon/realtime/client';
import { RealtimeProvider, useLiveQuery } from '@neon/realtime-react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { LiveNudgeRow, realtimeApi } from '../../lib/api';

const NudgeSubscriber: React.FC<{
  sealedQuery: SealedLiveQuery<LiveNudgeRow>;
  refreshQuery: () => Promise<SealedLiveQuery<LiveNudgeRow>>;
}> = ({ sealedQuery, refreshQuery }) => {
  const { state, setRealtimeStatus, refreshSquad } = useZeqon();
  const { data, status } = useLiveQuery(sealedQuery, { refreshQuery });
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (status === 'error') {
      setRealtimeStatus('error', data?.length ?? 0);
      return;
    }
    if (data !== undefined) {
      setRealtimeStatus('live', data.length);
      const currentIds = new Set(data.map((r) => r.id));
      if (seenIdsRef.current !== null) {
        const hasNew = data.some((r) => !seenIdsRef.current!.has(r.id));
        if (hasNew) {
          void refreshSquad();
          if (
            state.settings.nudgeNotifications &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification('Zeqon Squad Nudge', {
                body: 'A teammate just sent you an accountability nudge. Keep your streak alive!',
                icon: '/favicon.svg',
              });
            } catch {
              // ignore notification errors in restricted contexts
            }
          }
        }
      }
      seenIdsRef.current = currentIds;
    }
  }, [data, status, setRealtimeStatus, refreshSquad, state.settings.nudgeNotifications]);

  return null;
};

export const NeonRealtimeSync: React.FC = () => {
  const { authMode, authUser, setRealtimeStatus } = useZeqon();
  const [realtimeUrl, setRealtimeUrl] = useState<string | null>(null);
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<LiveNudgeRow> | null>(null);

  const refreshQuery = useCallback(async () => {
    const res = await realtimeApi.getNudgesLiveQuery();
    return res.sealed;
  }, []);

  useEffect(() => {
    setRealtimeUrl(null);
    setSealedQuery(null);
    if (typeof window === 'undefined' || authMode !== 'authenticated' || !authUser) {
      setRealtimeStatus('idle', 0);
      return;
    }

    let active = true;
    const connect = () => {
      setRealtimeStatus('connecting', 0);
      realtimeApi
        .getNudgesLiveQuery()
        .then((res) => {
          if (!active) return;
          setRealtimeUrl(res.realtimeUrl);
          setSealedQuery(res.sealed);
        })
        .catch(() => {
          if (!active) return;
          setRealtimeStatus('error', 0);
        });
    };
    connect();
    window.addEventListener('online', connect);

    return () => {
      active = false;
      window.removeEventListener('online', connect);
    };
  }, [authMode, authUser?.id, setRealtimeStatus]);

  const client = useMemo(() => {
    if (typeof window === 'undefined' || !realtimeUrl) return null;
    return createRealtimeClient({
      url: realtimeUrl,
      parsers: { ...nodePostgresParsers },
    });
  }, [realtimeUrl]);

  useEffect(() => {
    if (!client) return;
    return () => {
      try {
        client.close();
      } catch {
        // ignore close errors during teardown
      }
    };
  }, [client]);

  if (!client || !sealedQuery) return null;

  return (
    <RealtimeProvider key={authUser?.id ?? 'anon'} client={client}>
      <NudgeSubscriber sealedQuery={sealedQuery} refreshQuery={refreshQuery} />
    </RealtimeProvider>
  );
};
