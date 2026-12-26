import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderKanban, Home, Plus, Settings, Users } from 'lucide-react';
import { CreateVideoV3 } from './components/CreateVideoV3';
import { ResultPreviewV3 } from './components/ResultPreviewV3';
import { MyProjectsV3 } from './components/MyProjectsV3';
import { StudioSettingsPanel } from './components/StudioSettingsPanel';
import { CharacterReferenceLibrary } from './components/CharacterReferenceLibrary';
import {
  generateSrt,
  type LyricCue,
  type StoryScene,
} from './data/songTimeline';
import {
  createNewStudioProject,
  generateLrc,
  getActiveSceneForProject,
  type ExportHistoryEntry,
  type StudioProject,
} from './data/studioProject';
import {
  cloneProject,
  getBuiltInPresetById,
  loadAllProjects,
  parseProjectJson,
  saveAllProjects,
  serializeProjectJson,
} from './data/projectStorage';
import { buildVocalIntervalsFromLyrics } from './animation/lipSyncEngine';
import type { AudioAnalysisTrack, MusicAnalysisReport } from './audio/offlineAudioAnalyzer';
import { regenerateProjectConcept } from './production/autoProductionPipeline';

type MainNavId = 'home' | 'projects' | 'characters' | 'settings';
type HomeMode = 'create' | 'result';

const GLOBAL_LOGO_STORAGE_KEY = 'sidaps_studio_v3_global_logo_v1';

function loadInitialLogo(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    return window.localStorage.getItem(GLOBAL_LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function App() {
  const [projects, setProjects] = useState<StudioProject[]>(() => loadAllProjects());
  const [mainNav, setMainNav] = useState<MainNavId>('home');
  const [homeMode, setHomeMode] = useState<HomeMode>('create');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [draftVersion, setDraftVersion] = useState<number>(1);
  const [globalLogoUrl, setGlobalLogoUrl] = useState<string | null>(() => loadInitialLogo());

  // Playback & player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioTrackCacheRef = useRef<Map<string, AudioAnalysisTrack>>(new Map());
  const regenSeedMapRef = useRef<Map<string, number>>(new Map());

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [audioPlaybackError, setAudioPlaybackError] = useState<string | null>(null);
  const [debugSkeleton, setDebugSkeleton] = useState(false);
  const [customLogoImage, setCustomLogoImage] = useState<HTMLImageElement | null>(null);
  const [audioTrack, setAudioTrack] = useState<AudioAnalysisTrack | null>(null);

  const activeProject = useMemo(
    () => (activeProjectId ? projects.find((p) => p.id === activeProjectId) ?? null : null),
    [projects, activeProjectId],
  );

  const userProjectCount = useMemo(
    () => projects.filter((p) => !p.isBuiltInPreset).length,
    [projects],
  );

  // Persist projects cleanly
  useEffect(() => {
    saveAllProjects(projects);
  }, [projects]);

  // Persist global logo
  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      if (globalLogoUrl) {
        window.localStorage.setItem(GLOBAL_LOGO_STORAGE_KEY, globalLogoUrl);
      } else {
        window.localStorage.removeItem(GLOBAL_LOGO_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [globalLogoUrl]);

  // Load HTMLImageElement for custom logo (active project override or global logo)
  const effectiveLogoSrc = activeProject?.branding.customLogoUrl ?? globalLogoUrl;
  useEffect(() => {
    if (!effectiveLogoSrc) {
      setCustomLogoImage(null);
      return;
    }
    const img = new Image();
    img.onload = () => setCustomLogoImage(img);
    img.onerror = () => setCustomLogoImage(null);
    img.src = effectiveLogoSrc;
  }, [effectiveLogoSrc]);

  // Support optional deep-link query params (?project=<id>, ?view=<home|projects|settings>)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const projectParam = params.get('project');
    const viewParam = params.get('view');

    if (projectParam) {
      const found = projects.find((p) => p.id === projectParam);
      if (found) {
        setActiveProjectId(found.id);
        setDuration(found.duration);
        setHomeMode('result');
        setMainNav('home');
      }
    } else if (viewParam === 'projects' || viewParam === 'settings' || viewParam === 'home') {
      setMainNav(viewParam);
    }
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync audio element whenever activeProject changes
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setAudioPlaybackError(null);
    setDownloadModalOpen(false);

    if (activeProject) {
      setDuration(activeProject.duration);
      setAudioTrack(audioTrackCacheRef.current.get(activeProject.id) ?? null);
    } else {
      setDuration(0);
      setAudioTrack(null);
    }
  }, [activeProject?.id, activeProject?.audioSrc]);

  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  // Primary V3.0 CTA: BUAT VIDEO BARU — strictly isolated empty draft!
  const handleStartNewVideo = useCallback(() => {
    stopPlayback();
    setActiveProjectId(null);
    setDownloadModalOpen(false);
    setDraftVersion((v) => v + 1);
    setHomeMode('create');
    setMainNav('home');
  }, [stopPlayback]);

  const handleOpenProject = useCallback(
    (id: string) => {
      const target = projects.find((p) => p.id === id);
      if (!target) return;
      stopPlayback();
      setActiveProjectId(target.id);
      setDuration(target.duration);
      setHomeMode('result');
      setMainNav('home');
    },
    [projects, stopPlayback],
  );

  const handleProjectProduced = useCallback(
    (produced: StudioProject, decodedTrack?: AudioAnalysisTrack | null) => {
      stopPlayback();
      const withLogo: StudioProject =
        globalLogoUrl && !produced.branding.customLogoUrl
          ? {
              ...produced,
              branding: { ...produced.branding, enabled: true, customLogoUrl: globalLogoUrl },
            }
          : produced;

      if (decodedTrack) {
        audioTrackCacheRef.current.set(withLogo.id, decodedTrack);
      }

      setProjects((prev) => [withLogo, ...prev.filter((p) => p.id !== withLogo.id)]);
      setActiveProjectId(withLogo.id);
      setDuration(withLogo.duration);
      setHomeMode('result');
      setMainNav('home');
    },
    [globalLogoUrl, stopPlayback],
  );

  const updateActiveProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) => (p.id === activeProjectId ? updater(p) : p)),
      );
    },
    [activeProjectId],
  );

  const previousOpeningSignatures = useMemo(
    () =>
      projects
        .map((p) => p.openingSignature ?? p.creativePlan?.storyPlan?.openingSignature)
        .filter((sig): sig is NonNullable<typeof sig> => Boolean(sig)),
    [projects],
  );

  const handleRegenerateConcept = useCallback(() => {
    if (!activeProject) return;
    stopPlayback();
    const nextSeed = (regenSeedMapRef.current.get(activeProject.id) ?? 0) + 1;
    regenSeedMapRef.current.set(activeProject.id, nextSeed);
    updateActiveProject((prev) =>
      regenerateProjectConcept(prev, nextSeed, undefined, previousOpeningSignatures),
    );
  }, [activeProject, previousOpeningSignatures, stopPlayback, updateActiveProject]);

  const handleRenameProject = useCallback((id: string, nextTitle: string) => {
    const clean = nextTitle.trim();
    if (!clean) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === id && !p.isBuiltInPreset
          ? { ...p, title: clean, updatedAt: new Date().toISOString() }
          : p,
      ),
    );
  }, []);

  const handleDuplicateProject = useCallback((id: string) => {
    setProjects((prev) => {
      const target = prev.find((p) => p.id === id);
      if (!target) return prev;
      const copy = cloneProject(target);
      const now = new Date().toISOString();
      copy.id = `${target.id}-copy-${Date.now().toString(36)}`;
      copy.title = `${target.title} (Salinan)`;
      copy.isBuiltInPreset = false;
      copy.createdAt = now;
      copy.updatedAt = now;
      return [copy, ...prev];
    });
  }, []);

  const handleDeleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== id || p.isBuiltInPreset));
      if (activeProjectId === id) {
        stopPlayback();
        setActiveProjectId(null);
        setHomeMode('create');
      }
    },
    [activeProjectId, stopPlayback],
  );

  const handleExportProjectJson = useCallback((project: StudioProject) => {
    const json = serializeProjectJson(project);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug =
      project.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'sidaps-project';
    a.download = `${slug}.sidaps.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);

  const handleImportProjectJson = useCallback(
    (jsonText: string) => {
      const { project: imported } = parseProjectJson(jsonText);
      if (!imported) return;
      setProjects((prev) => [imported, ...prev.filter((p) => p.id !== imported.id)]);
      setActiveProjectId(imported.id);
      setDuration(imported.duration);
      setHomeMode('result');
      setMainNav('home');
    },
    [],
  );

  // Playback controls
  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !activeProject?.audioSrc) {
      setAudioPlaybackError(
        'File musik belum terhubung pada proyek ini. Unggah ulang MP3/WAV untuk memutar.',
      );
      return;
    }

    if (audio.paused) {
      setAudioPlaybackError(null);
      if (audio.readyState === 0) {
        audio.load();
      }
      void audio
        .play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch(() => {
          setIsPlaying(false);
          setAudioPlaybackError(
            'Audio belum dapat diputar. Pastikan file musik masih tersedia atau unggah ulang MP3.',
          );
        });
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [activeProject?.audioSrc]);

  const handleSeek = useCallback((time: number, autoPlay?: boolean) => {
    const audio = audioRef.current;
    const maxDur = duration || activeProject?.duration || 0;
    const clamped = Math.max(0, Math.min(maxDur, time));
    setCurrentTime(clamped);
    if (audio) {
      try {
        audio.currentTime = clamped;
      } catch {
        // Ignore seek before metadata loaded
      }
      if (autoPlay && audio.paused) {
        void audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }
  }, [activeProject?.duration, duration]);

  const handleRelinkAudioFile = useCallback(
    (file: File) => {
      if (!activeProject) return;
      const url = URL.createObjectURL(file);
      const probe = new Audio(url);
      probe.onloadedmetadata = () => {
        const nextDur =
          Number.isFinite(probe.duration) && probe.duration > 0
            ? Number(probe.duration.toFixed(2))
            : activeProject.duration;
        updateActiveProject((prev) => ({
          ...prev,
          audioSrc: url,
          audioFileName: file.name,
          duration: nextDur,
          updatedAt: new Date().toISOString(),
        }));
        setDuration(nextDur);
        setAudioPlaybackError(null);
      };
      probe.onerror = () => {
        updateActiveProject((prev) => ({
          ...prev,
          audioSrc: url,
          audioFileName: file.name,
          updatedAt: new Date().toISOString(),
        }));
        setAudioPlaybackError(null);
      };
    },
    [activeProject, updateActiveProject],
  );

  const handleUpdateLyrics = useCallback(
    (nextLyrics: LyricCue[]) => {
      updateActiveProject((prev) => ({
        ...prev,
        lyrics: nextLyrics,
        rawLyricsText: nextLyrics.map((l) => l.text).join('\n'),
        vocalIntervals: buildVocalIntervalsFromLyrics(
          nextLyrics,
          prev.duration,
          Math.max(0, prev.duration - 3.5),
        ),
        lyricAlignmentStatus: nextLyrics.length > 0 ? 'aligned' : 'none',
        updatedAt: new Date().toISOString(),
      }));
    },
    [updateActiveProject],
  );

  const handleResetLyrics = useCallback(() => {
    if (!activeProject) return;
    const builtIn = getBuiltInPresetById(activeProject.id);
    if (builtIn) {
      handleUpdateLyrics(builtIn.lyrics);
    }
  }, [activeProject, handleUpdateLyrics]);

  const handleDownloadSrt = useCallback(() => {
    if (!activeProject) return;
    const content = generateSrt(activeProject.lyrics);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.title.replace(/[^\w\s-]/g, '').trim() || 'lirik'}.srt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [activeProject]);

  const handleDownloadLrc = useCallback(() => {
    if (!activeProject) return;
    const content = generateLrc(activeProject.lyrics, activeProject.title, activeProject.artist);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.title.replace(/[^\w\s-]/g, '').trim() || 'lirik'}.lrc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, [activeProject]);

  const handleUpgradeCopyToV21 = useCallback(() => {
    if (!activeProject) return;
    const upgraded = createNewStudioProject({
      title: `${activeProject.title} (Versi Edit)`,
      artist: activeProject.artist,
      audioSrc: activeProject.audioSrc,
      audioFileName: activeProject.audioFileName,
      duration: activeProject.duration,
      bpm: activeProject.bpm,
      genre: activeProject.genre,
      mood: activeProject.mood,
      lyrics: activeProject.lyrics,
      rawLyricsText: activeProject.rawLyricsText,
      musicReport: activeProject.musicReport ?? null,
      visualPresentation: activeProject.visualPresentation ?? "classic",
      vocalCasting: activeProject.vocalCasting,
    });
    handleProjectProduced(upgraded, audioTrack);
  }, [activeProject, audioTrack, handleProjectProduced]);

  const handleAudioTrackReady = useCallback(
    (track: AudioAnalysisTrack | null) => {
      setAudioTrack(track);
      if (track && activeProjectId) {
        audioTrackCacheRef.current.set(activeProjectId, track);
      }
    },
    [activeProjectId],
  );

  const handleMusicReportReady = useCallback(
    (report: MusicAnalysisReport) => {
      updateActiveProject((prev) => ({
        ...prev,
        musicReport: report,
        bpm: prev.bpmManualOverride ? prev.bpm : report.estimatedBpm || prev.bpm,
      }));
    },
    [updateActiveProject],
  );

  const handleExportCompleted = useCallback(
    (entry: ExportHistoryEntry) => {
      updateActiveProject((prev) => ({
        ...prev,
        exportHistory: [entry, ...(prev.exportHistory ?? [])],
      }));
    },
    [updateActiveProject],
  );

  const allExports = useMemo(
    () =>
      projects.flatMap((p) =>
        (p.exportHistory ?? []).map((ex) => ({
          ...ex,
          projectTitle: p.title,
        })),
      ),
    [projects],
  );

  const activeSceneState = useMemo(
    () =>
      activeProject
        ? getActiveSceneForProject(currentTime, activeProject)
        : null,
    [activeProject, currentTime],
  );

  const navItems: Array<{
    id: MainNavId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Beranda', icon: Home },
    { id: 'projects', label: 'Proyek Saya', icon: FolderKanban },
    { id: 'characters', label: 'Karakter', icon: Users },
    { id: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#07090F] text-[#F8FAFC] antialiased selection:bg-[#D8BC94]/30 selection:text-white">
      {/* Hidden Master Audio Element (strictly bound only when a project result is active) */}
      <audio
        ref={audioRef}
        src={activeProject && homeMode === 'result' ? activeProject.audioSrc : undefined}
        preload="metadata"
        crossOrigin="anonymous"
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          if (activeProject && homeMode === 'result') {
            setIsPlaying(false);
            setAudioPlaybackError(
              'Berkas audio tidak ditemukan atau sesi sebelumnya telah berakhir. Unggah ulang file MP3 untuk memutar.',
            );
          }
        }}
        className="hidden"
      />

      {/* Minimalist Top Bar (3 Navigation Items + Primary New Video CTA) */}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#07090F]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMainNav('home')}
            className="flex items-center gap-2.5 text-left shrink-0"
          >
            {effectiveLogoSrc ? (
              <img
                src={effectiveLogoSrc}
                alt="SIDAPS MUSIC"
                className="h-7 max-w-[130px] object-contain"
              />
            ) : (
              <span className="text-sm font-semibold tracking-[0.14em] text-[#F8FAFC] whitespace-nowrap">
                SIDAPS <span className="font-normal text-[#D8BC94]">STUDIO</span>
              </span>
            )}
          </button>

          {/* Desktop 3-Item Main Navigation */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = mainNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-${item.id}`}
                  onClick={() => setMainNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white/8 text-[#F8FAFC]'
                      : 'text-[#9AA6BE] hover:bg-white/4 hover:text-[#E2E8F0]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#D8BC94]' : ''}`} />
                  <span>{item.label}</span>
                  {item.id === 'projects' && userProjectCount > 0 && (
                    <span className="font-mono text-[11px] tabular-nums text-[#8B97B0]">
                      ({userProjectCount})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Global One-Click New Video CTA */}
          <button
            type="button"
            data-testid="global-new-video-btn"
            onClick={handleStartNewVideo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D8BC94] px-3.5 py-2 text-xs font-semibold text-[#07090F] transition-colors hover:bg-[#E7CFA9] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>BUAT VIDEO BARU</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 md:pb-14 md:pt-9">
        {mainNav === 'home' && homeMode === 'create' && (
          <CreateVideoV3
            draftKey={`v3-draft-${draftVersion}`}
            onProjectProduced={handleProjectProduced}
            onOpenMyProjects={() => setMainNav('projects')}
            projectCount={userProjectCount}
            previousOpeningSignatures={previousOpeningSignatures}
          />
        )}

        {mainNav === 'home' && homeMode === 'result' && activeProject && (
          <ResultPreviewV3
            project={activeProject}
            audioRef={audioRef}
            audioTrack={audioTrack}
            vocalStemTrack={null}
            customLogoImage={customLogoImage}
            debugSkeleton={debugSkeleton}
            currentTime={currentTime}
            duration={duration || activeProject.duration}
            isPlaying={isPlaying}
            activeSceneId={activeSceneState?.scene.id ?? activeProject.scenes[0]?.id ?? 'intro'}
            downloadModalOpen={downloadModalOpen}
            externalAudioError={audioPlaybackError}
            onStartNewVideo={handleStartNewVideo}
            onOpenDownloadModal={() => setDownloadModalOpen(true)}
            onCloseDownloadModal={() => setDownloadModalOpen(false)}
            onRegenerateConcept={handleRegenerateConcept}
            onUpdateProject={updateActiveProject}
            onUpgradeCopyToV21={handleUpgradeCopyToV21}
            onSelectScene={(scene: StoryScene) => handleSeek(scene.start, isPlaying)}
            onUpdateLyrics={handleUpdateLyrics}
            onResetLyrics={handleResetLyrics}
            onDownloadSrt={handleDownloadSrt}
            onDownloadLrc={handleDownloadLrc}
            onTimeUpdate={setCurrentTime}
            onDurationChange={setDuration}
            onPlayingChange={setIsPlaying}
            onSeek={handleSeek}
            onTogglePlay={handleTogglePlay}
            onRelinkAudioFile={handleRelinkAudioFile}
            onAudioTrackReady={handleAudioTrackReady}
            onMusicReportReady={handleMusicReportReady}
            onExportCompleted={handleExportCompleted}
          />
        )}

        {mainNav === 'projects' && (
          <MyProjectsV3
            projects={projects}
            activeProjectId={activeProjectId}
            customLogoImage={customLogoImage}
            onStartNewVideo={handleStartNewVideo}
            onOpenProject={handleOpenProject}
            onRenameProject={handleRenameProject}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onExportProjectJson={handleExportProjectJson}
          />
        )}

        {mainNav === 'characters' && <CharacterReferenceLibrary />}

        {mainNav === 'settings' && (
          <StudioSettingsPanel
            project={activeProject}
            globalLogoUrl={globalLogoUrl}
            debugSkeleton={debugSkeleton}
            onToggleDebugSkeleton={setDebugSkeleton}
            onUpdateGlobalLogo={setGlobalLogoUrl}
            onUpdateProject={updateActiveProject}
            onImportProjectJson={handleImportProjectJson}
            onExportProjectJson={handleExportProjectJson}
            onCreateProjectFromDevLab={handleProjectProduced}
            allExports={allExports}
          />
        )}
      </main>

      {/* Compact Mobile 3-Item Bottom Navigation (<= 15% viewport height) */}
      <nav
        aria-label="Navigasi seluler"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#07090F]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid h-14 grid-cols-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = mainNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`mobile-nav-${item.id}`}
                onClick={() => setMainNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#D8BC94]' : 'text-[#8B97B0]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
