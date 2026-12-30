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
  const prevCountRef = useRef<number | null>(null);

  useEffect(() => {
    if (status === 'error') {
      setRealtimeStatus('error', data?.length ?? 0);
      return;
    }
    if (data !== undefined) {
      setRealtimeStatus('live', data.length);
      if (prevCountRef.current !== null && data.length > prevCountRef.current) {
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
      prevCountRef.current = data.length;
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
    if (typeof window === 'undefined' || authMode !== 'authenticated' || !authUser) {
      setRealtimeUrl(null);
      setSealedQuery(null);
      setRealtimeStatus('idle', 0);
      return;
    }

    let active = true;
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

    return () => {
      active = false;
    };
  }, [authMode, authUser?.id, setRealtimeStatus]);

  const client = useMemo(() => {
    if (typeof window === 'undefined' || !realtimeUrl) return null;
    return createRealtimeClient({
      url: realtimeUrl,
      parsers: { ...nodePostgresParsers },
    });
  }, [realtimeUrl]);

  if (!client || !sealedQuery) return null;

  return (
    <RealtimeProvider client={client}>
      <NudgeSubscriber sealedQuery={sealedQuery} refreshQuery={refreshQuery} />
    </RealtimeProvider>
  );
};
