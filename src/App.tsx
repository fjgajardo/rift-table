import { useEffect, useState } from 'react';
import {
  FALLBACK_BATTLEFIELDS,
  fetchBattlefields,
  type BattlefieldCard,
} from './battlefields';
import { useRiftTable, type PlayerProfile, type PlayerRole } from './useRiftTable';
import { VideoTile } from './VideoTile';

const PLAYER_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#06b6d4', '#a855f7'];
const PROFILE_STORAGE_KEY = 'rift-table-profile-v2';

function getOrCreateRoomId() {
  const existing = window.location.hash.slice(1);
  if (existing) return existing;

  const newId = Math.random().toString(36).slice(2, 8);
  window.location.hash = newId;
  return newId;
}

function loadSavedProfile(): { name: string; color: string } | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { name?: string; color?: string };
    if (parsed.name && parsed.color) return { name: parsed.name, color: parsed.color };
  } catch {
    // Ignore storage errors
  }
  return null;
}

type FeedItem = {
  id: string;
  label: string;
  color: string;
  stream: MediaStream;
  muted?: boolean;
};

export default function App() {
  const [roomId] = useState(getOrCreateRoomId);
  const [savedProfile] = useState(loadSavedProfile);
  const [hasJoined, setHasJoined] = useState(false);

  const [localProfile, setLocalProfile] = useState<PlayerProfile>({
    name: savedProfile?.name ?? 'Player',
    color: savedProfile?.color ?? PLAYER_COLORS[0],
    role: 'player',
  });

  const [showProfileModal, setShowProfileModal] = useState(true);
  const [draftName, setDraftName] = useState(savedProfile?.name ?? '');
  const [draftColor, setDraftColor] = useState(savedProfile?.color ?? PLAYER_COLORS[0]);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [bfCards, setBfCards] = useState<BattlefieldCard[]>(FALLBACK_BATTLEFIELDS);
  const [zoomedBf, setZoomedBf] = useState<BattlefieldCard | null>(null);

  const { selfId, peers, profiles, tableState, updateTableState, replaceVideoTrack } = useRiftTable(
    roomId,
    localStream,
    localProfile
  );

  // Fetch live Battlefields with artwork from /api/battlefields
  useEffect(() => {
    fetchBattlefields().then(setBfCards);
  }, []);

  // Only request webcam after joining as a Player (never for Spectators)
  useEffect(() => {
    if (!hasJoined || localProfile.role === 'spectator') {
      setLocalStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return null;
      });
      return;
    }

    let activeStream: MediaStream | null = null;
    let cancelled = false;

    const loadCameras = async () => {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!cancelled) {
        setCameras(devices.filter((d) => d.kind === 'videoinput'));
      }
    };

    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        setLocalStream(stream);
        setCameraError(null);
        const currentTrack = stream.getVideoTracks()[0];
        setSelectedDeviceId(currentTrack?.getSettings().deviceId ?? '');
        await loadCameras();
      })
      .catch((err: Error) => {
        if (!cancelled) setCameraError(err.message);
      });

    navigator.mediaDevices.addEventListener('devicechange', loadCameras);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener('devicechange', loadCameras);
      activeStream?.getTracks().forEach((track) => track.stop());
    };
  }, [hasJoined, localProfile.role]);

  // Press Escape to exit Focus mode or close zoomed Battlefield card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusedId(null);
        setZoomedBf(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleJoin = (role: PlayerRole) => {
    const next: PlayerProfile = {
      name: draftName.trim() || (role === 'spectator' ? 'Spectator' : 'Player'),
      color: draftColor,
      role,
    };
    setLocalProfile(next);
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ name: next.name, color: next.color }));
    setHasJoined(true);
    setShowProfileModal(false);
  };

  const handleCameraChange = async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    setCameraError(null);

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      const oldTrack = localStream?.getVideoTracks()[0];
      const newTrack = nextStream.getVideoTracks()[0];

      if (oldTrack && newTrack) {
        await replaceVideoTrack(oldTrack, newTrack);
        oldTrack.stop();
      }

      setLocalStream(nextStream);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to switch camera');
    }
  };

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const setBattlefield = (index: number, value: string) => {
    updateTableState((prev) => {
      const next = [...prev.battlefields];
      next[index] = value;
      return { ...prev, battlefields: next };
    });
  };

  const toggleThirdBattlefield = () => {
    updateTableState((prev) => ({
      ...prev,
      battlefields:
        prev.battlefields.length < 3 ? [...prev.battlefields, ''] : prev.battlefields.slice(0, 2),
    }));
  };

  const adjustVp = (playerId: string, delta: number) => {
    updateTableState((prev) => ({
      ...prev,
      vp: { ...prev.vp, [playerId]: Math.max(0, (prev.vp[playerId] ?? 0) + delta) },
    }));
  };

  const getPlayerProfile = (id: string): PlayerProfile =>
    profiles[id] ?? { name: `Peer ${id.slice(0, 4)}`, color: '#71717a', role: 'player' };

  // Build active player video feeds (excluding spectators)
  const remoteFeeds: FeedItem[] = Object.entries(peers)
    .filter(([peerId]) => profiles[peerId]?.role !== 'spectator')
    .map(([peerId, stream]) => {
      const profile = getPlayerProfile(peerId);
      return { id: peerId, label: profile.name, color: profile.color, stream };
    });

  const localFeed: FeedItem | null =
    localProfile.role === 'player' && localStream
      ? {
          id: selfId,
          label: `${localProfile.name} (You)`,
          color: localProfile.color,
          stream: localStream,
          muted: true,
        }
      : null;

  // Order feeds: remote opponents first, you last (so you are at the bottom)
  const feeds: FeedItem[] = [...remoteFeeds, ...(localFeed ? [localFeed] : [])];

  const spectatorCount = Object.values(profiles).filter((p) => p.role === 'spectator').length;

  const activeFocusedId = feeds.some((f) => f.id === focusedId) ? focusedId : null;
  const focusedFeed = feeds.find((f) => f.id === activeFocusedId) ?? null;
  const sideFeeds = feeds.filter((f) => f.id !== activeFocusedId);

  // Split feeds into top and bottom rows around the Battlefield Strip
  let topFeeds: FeedItem[] = [];
  let bottomFeeds: FeedItem[] = [];

  if (feeds.length === 1) {
    bottomFeeds = feeds;
  } else if (feeds.length === 2) {
    topFeeds = [feeds[0]];
    bottomFeeds = [feeds[1]];
  } else if (feeds.length >= 3) {
    const splitAt = Math.ceil(feeds.length / 2);
    topFeeds = feeds.slice(0, splitAt);
    bottomFeeds = feeds.slice(splitAt);
  }

  const bfByName = Object.fromEntries(bfCards.map((c) => [c.name, c]));
  const groupedBattlefields = bfCards.reduce<Record<string, BattlefieldCard[]>>((acc, card) => {
    (acc[card.set] ??= []).push(card);
    return acc;
  }, {});

  const battlefieldStrip = (
    <section className="bf-strip" aria-label="Active Battlefields">
      <div className="bf-slots">
        {tableState.battlefields.map((selectedBf, idx) => {
          const card = selectedBf ? bfByName[selectedBf] : null;
          return (
            <div key={idx} className="bf-slot">
              {card?.imageUrl ? (
                <button
                  type="button"
                  className="bf-thumb-btn"
                  onClick={() => setZoomedBf(card)}
                  title={`Inspect ${card.name}`}
                >
                  <img src={card.imageUrl} alt={card.name} className="bf-thumb" />
                </button>
              ) : (
                <span className="bf-slot-label">BF {idx + 1}</span>
              )}

              <select
                className="bf-select"
                value={selectedBf}
                onChange={(e) => setBattlefield(idx, e.target.value)}
                aria-label={`Battlefield ${idx + 1}`}
              >
                <option value="">— Select Battlefield —</option>
                {Object.entries(groupedBattlefields).map(([setName, cards]) => (
                  <optgroup key={setName} label={setName}>
                    {cards.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      <button
        className="bf-count-btn"
        onClick={toggleThirdBattlefield}
        title={tableState.battlefields.length < 3 ? 'Add 3rd Battlefield' : 'Remove 3rd Battlefield'}
      >
        {tableState.battlefields.length < 3 ? '+ 3rd BF' : '− 3rd BF'}
      </button>
    </section>
  );

  return (
    <div className="table-shell">
      {/* Slim Top Bar */}
      <header className="top-bar">
        <div className="bar-group">
          <span className="brand">Rift Table</span>
          <button className="pill-btn" onClick={handleCopyLink}>
            #{roomId} · {copied ? 'Copied!' : 'Copy Link'}
          </button>
          <button
            className="pill-btn profile-btn"
            onClick={() => {
              setDraftName(localProfile.name);
              setDraftColor(localProfile.color);
              setShowProfileModal(true);
            }}
          >
            <span className="color-dot" style={{ background: localProfile.color }} />
            {localProfile.name}
            {localProfile.role === 'spectator' && <span className="spec-tag">Spectator</span>}
          </button>
        </div>

        <div className="bar-group">
          <span className="peer-count">
            {feeds.length} playing{spectatorCount > 0 ? ` · ${spectatorCount} watching` : ''}
          </span>

          {localProfile.role === 'player' && cameras.length > 0 && (
            <select
              className="cam-select"
              value={selectedDeviceId}
              onChange={(e) => handleCameraChange(e.target.value)}
              aria-label="Select camera"
            >
              {cameras.map((cam, idx) => (
                <option key={cam.deviceId} value={cam.deviceId}>
                  {cam.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      {cameraError && <div className="error-banner">Camera error: {cameraError}</div>}

      {/* Main Stage */}
      <main className="video-stage">
        {focusedFeed ? (
          <div className="focus-wrapper">
            {battlefieldStrip}
            <div className="focus-layout">
              <div className="focus-main">
                <VideoTile
                  stream={focusedFeed.stream}
                  label={focusedFeed.label}
                  color={focusedFeed.color}
                  vp={tableState.vp[focusedFeed.id] ?? 0}
                  muted={focusedFeed.muted}
                  isFocused
                  onToggleFocus={() => setFocusedId(null)}
                  onAdjustVp={(delta) => adjustVp(focusedFeed.id, delta)}
                />
              </div>
              {sideFeeds.length > 0 && (
                <div className="focus-strip">
                  {sideFeeds.map((feed) => (
                    <VideoTile
                      key={feed.id}
                      stream={feed.stream}
                      label={feed.label}
                      color={feed.color}
                      vp={tableState.vp[feed.id] ?? 0}
                      muted={feed.muted}
                      isFocused={false}
                      onToggleFocus={() => setFocusedId(feed.id)}
                      onAdjustVp={(delta) => adjustVp(feed.id, delta)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : feeds.length === 0 ? (
          <div className="table-split">
            {battlefieldStrip}
            <div className="empty-table">
              Waiting for players to join room <strong>#{roomId}</strong>...
            </div>
          </div>
        ) : (
          <div className="table-split">
            {topFeeds.length > 0 && (
              <div className={`player-row cols-${topFeeds.length}`}>
                {topFeeds.map((feed) => (
                  <VideoTile
                    key={feed.id}
                    stream={feed.stream}
                    label={feed.label}
                    color={feed.color}
                    vp={tableState.vp[feed.id] ?? 0}
                    muted={feed.muted}
                    isFocused={false}
                    onToggleFocus={() => setFocusedId(feed.id)}
                    onAdjustVp={(delta) => adjustVp(feed.id, delta)}
                  />
                ))}
              </div>
            )}

            {battlefieldStrip}

            {bottomFeeds.length > 0 && (
              <div className={`player-row cols-${bottomFeeds.length}`}>
                {bottomFeeds.map((feed) => (
                  <VideoTile
                    key={feed.id}
                    stream={feed.stream}
                    label={feed.label}
                    color={feed.color}
                    vp={tableState.vp[feed.id] ?? 0}
                    muted={feed.muted}
                    isFocused={false}
                    onToggleFocus={() => setFocusedId(feed.id)}
                    onAdjustVp={(delta) => adjustVp(feed.id, delta)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Join / Role Selection Modal */}
      {showProfileModal && (
        <div className="modal-backdrop">
          <div className="profile-modal">
            <h3>{hasJoined ? 'Table Settings' : `Join Room #${roomId}`}</h3>
            <label>
              Display Name
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g. Fernando"
                maxLength={20}
                autoFocus
              />
            </label>

            <div className="color-picker">
              <span>Player Color</span>
              <div className="color-swatches">
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`swatch ${draftColor === c ? 'selected' : ''}`}
                    style={{ background: c }}
                    onClick={() => setDraftColor(c)}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="join-btn" onClick={() => handleJoin('player')}>
                Join as Player
              </button>
              <button
                type="button"
                className="spectate-btn"
                onClick={() => handleJoin('spectator')}
              >
                Join as Spectator
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Zoomed Battlefield Card Modal */}
      {zoomedBf && (
        <div className="modal-backdrop" onClick={() => setZoomedBf(null)}>
          <div className="bf-zoom-card" onClick={(e) => e.stopPropagation()}>
            <img src={zoomedBf.imageUrl} alt={zoomedBf.name} />
            <button className="pill-btn" onClick={() => setZoomedBf(null)}>
              Close (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}