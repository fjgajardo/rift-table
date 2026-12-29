import { useCallback, useEffect, useRef, useState } from 'react';
import { joinRoom } from 'trystero';

export type PlayerRole = 'player' | 'spectator';

export type PlayerProfile = {
  name: string;
  color: string;
  role: PlayerRole;
};

export type TableState = {
  vp: Record<string, number>;
  battlefields: string[];
};

const INITIAL_STATE: TableState = {
  vp: {},
  battlefields: ['', ''],
};

export function useRiftTable(
  roomId: string,
  localStream: MediaStream | null,
  localProfile: PlayerProfile
) {
  const [selfId, setSelfId] = useState<string>('local');
  const [peers, setPeers] = useState<Record<string, MediaStream>>({});
  const [profiles, setProfiles] = useState<Record<string, PlayerProfile>>({});
  const [tableState, setTableState] = useState<TableState>(INITIAL_STATE);

  const roomRef = useRef<ReturnType<typeof joinRoom> | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const hasAddedInitialStreamRef = useRef(false);
  const latestStateRef = useRef<TableState>(INITIAL_STATE);
  const latestProfileRef = useRef<PlayerProfile>(localProfile);

  const sendStateRef = useRef<((state: TableState, target?: string) => void) | null>(null);
  const sendProfileRef = useRef<((profile: PlayerProfile, target?: string) => void) | null>(null);

  useEffect(() => {
    latestStateRef.current = tableState;
  }, [tableState]);

  useEffect(() => {
    latestProfileRef.current = localProfile;
    setProfiles((prev) => ({ ...prev, [selfId]: localProfile }));
    sendProfileRef.current?.(localProfile);
  }, [localProfile, selfId]);

  useEffect(() => {
    localStreamRef.current = localStream;

    if (localStream && roomRef.current && !hasAddedInitialStreamRef.current) {
      roomRef.current.addStream(localStream);
      hasAddedInitialStreamRef.current = true;
    }
  }, [localStream]);

  useEffect(() => {
    if (!roomId) return;

    const room = joinRoom({ appId: 'riftbound-webcam-table-v1' }, roomId);
    roomRef.current = room;
    hasAddedInitialStreamRef.current = false;

    let cancelled = false;
    room.getSelf().then(({ peerId }) => {
      if (cancelled) return;
      setSelfId(peerId);
      setProfiles((prev) => ({ ...prev, [peerId]: latestProfileRef.current }));
    });

    const stateAction = room.makeAction<TableState>('tableState');
    sendStateRef.current = (state, target) =>
      target ? stateAction.send(state, { target }) : stateAction.send(state);

    stateAction.onMessage((incomingState) => {
      setTableState(incomingState);
    });

    const profileAction = room.makeAction<PlayerProfile>('playerInfo');
    sendProfileRef.current = (profile, target) =>
      target ? profileAction.send(profile, { target }) : profileAction.send(profile);

    profileAction.onMessage((incomingProfile, { peerId }) => {
      setProfiles((prev) => ({ ...prev, [peerId]: incomingProfile }));
    });

    room.onPeerStream((stream, { peerId }) => {
      setPeers((prev) => ({ ...prev, [peerId]: stream }));
    });

    room.onPeerLeave(({ peerId }) => {
      setPeers((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      setProfiles((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
    });

    if (localStreamRef.current) {
      room.addStream(localStreamRef.current);
      hasAddedInitialStreamRef.current = true;
    }

    room.onPeerJoin(({ peerId }) => {
      if (localStreamRef.current) {
        room.addStream(localStreamRef.current, { target: peerId });
      }
      stateAction.send(latestStateRef.current, { target: peerId });
      profileAction.send(latestProfileRef.current, { target: peerId });
    });

    return () => {
      cancelled = true;
      room.leave();
      roomRef.current = null;
      hasAddedInitialStreamRef.current = false;
    };
  }, [roomId]);

  const updateTableState = useCallback((updater: (prev: TableState) => TableState) => {
    setTableState((prev) => {
      const next = updater(prev);
      sendStateRef.current?.(next);
      return next;
    });
  }, []);

  const replaceVideoTrack = useCallback(
    async (oldTrack: MediaStreamTrack, newTrack: MediaStreamTrack) => {
      if (roomRef.current) {
        await roomRef.current.replaceTrack(oldTrack, newTrack);
      }
    },
    []
  );

  return { selfId, peers, profiles, tableState, updateTableState, replaceVideoTrack };
}