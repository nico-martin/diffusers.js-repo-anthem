import { useEffect, useRef, useState } from "react";
import exampleData from "./examples.json";
import type { GenreOption } from "./constants";
import type { RepoInfo, RunOptions, SongSpec, StoreSnapshot } from "./types";

export interface Track {
  id: string;
  created: number;
  song: SongSpec;
  repo: RepoInfo;
  // Older IndexedDB tracks may be quantized or predate precision metadata.
  options: RunOptions & { precision?: "BF16" | "INT4" | "INT8" };
  audio: Blob | string;
  cover: Blob | string | null;
  duration: number;
  peaks: Float32Array | null;
  seed: number | null;
}

function example(repo: keyof typeof exampleData, genre: GenreOption): Track {
  const fullName = `huggingface/${repo}`;
  const { song, seed, peaks, duration, precision } = exampleData[repo];
  if (precision !== "BF16" && precision !== "INT8" && precision !== "INT4") {
    throw new Error(`Unknown ACE-Step precision for ${repo}`);
  }
  return {
    id: repo,
    created: 0,
    seed,
    duration,
    peaks: Float32Array.from(peaks),
    audio: `/examples/${repo}.mp3?v=${seed}`,
    cover: `/examples/${repo}.webp?v=${seed}`,
    repo: {
      owner: "huggingface",
      fullName,
      repo,
      language: "",
      description: "",
      topics: [],
      stars: 0,
      readmeClean: "",
      readmeFallbackUsed: false,
    },
    options: { repoInput: fullName, vocalLanguage: "en", lengthSeconds: 60, genre, precision },
    song,
  };
}

export const examples = [
  example("transformers.js", "Musical theatre"),
  example("diffusers.js", "Eurodance"),
  example("tokenizers.js", "Punk"),
];

// Structured cloning preserves Blobs and typed arrays without base64 copies.
function libraryTransaction(action: "list" | "put" | "delete", track?: Track) {
  return new Promise<Track[]>((resolve, reject) => {
    const request = indexedDB.open("repo-anthem", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("tracks", { keyPath: "id" });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction("tracks", action === "list" ? "readonly" : "readwrite");
        const store = tx.objectStore("tracks");
        const read = action === "list" ? store.getAll() : null;
        if (action === "put") store.put(track);
        if (action === "delete") store.delete(track!.id);
        tx.oncomplete = () => resolve(read?.result ?? []);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export function useLibrary(snap: StoreSnapshot) {
  const [saved, setSaved] = useState<Track[]>([]);
  const [selected, select] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [warning, warn] = useState("");
  const last = useRef<Track | null>(null);
  const pending = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    libraryTransaction("list")
      .then((rows) => {
        if (active)
          setSaved((current) =>
            [...current, ...rows.filter((row) => !current.some((t) => t.id === row.id))].sort(
              (a, b) => b.created - a.created,
            ),
          );
      })
      .catch(() =>
        warn("Browser storage is unavailable. Download your songs before leaving this page."),
      );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const { audioBlob, coverBlob, song, repoInfo, lastOptions } = snap;
    if (!audioBlob || !song || !repoInfo || !lastOptions) return;
    const previous = last.current;
    const sameAudio = previous?.audio === audioBlob;
    if (sameAudio && previous.cover === coverBlob) return;
    // Save audio immediately, then update the same record when artwork finishes.
    const track: Track = {
      id: sameAudio ? previous.id : crypto.randomUUID(),
      created: sameAudio ? previous.created : Date.now(),
      repo: repoInfo,
      options: { ...lastOptions, precision: "BF16" },
      audio: audioBlob,
      cover: coverBlob,
      song,
      seed: snap.songSeed,
      duration: snap.audioDuration,
      peaks: snap.waveformPeaks,
    };
    pending.current = track.id;
    last.current = track;
    setSaved((rows) => [track, ...rows.filter((row) => row.id !== track.id)]);
    libraryTransaction("put", track).catch(() =>
      warn("Couldn’t save this track in browser storage. Download it before leaving the page."),
    );
  }, [snap.audioBlob, snap.coverBlob]);

  useEffect(() => {
    if (!snap.running && pending.current) {
      const id = pending.current;
      pending.current = null;
      if (!playing && !showDetails) select(id);
    }
  }, [snap.running]);

  async function remove(track: Track) {
    try {
      await libraryTransaction("delete", track);
      setSaved((rows) => rows.filter((row) => row.id !== track.id));
      setPlaying(false);
      setShowDetails(false);
      select(null);
    } catch {
      warn("Couldn’t remove the track from browser storage.");
    }
  }
  const tracks = [...saved, ...examples];
  const current = tracks.find((t) => t.id === selected) ?? tracks[0];
  // Keep the current song stable when a new recording is inserted at the top.
  useEffect(() => {
    if (selected === null && (playing || showDetails)) select(current.id);
  }, [current.id, selected, playing, showDetails]);
  function playTrack(id: string) {
    select(id);
    setPlaying(current.id === id ? !playing : true);
  }
  function skip(step: number) {
    const next = (tracks.indexOf(current) + step + tracks.length) % tracks.length;
    select(tracks[next].id);
    setPlaying(true);
  }
  return {
    tracks,
    current,
    playTrack,
    skip,
    playing,
    setPlaying,
    showDetails,
    setShowDetails,
    remove,
    warning,
  };
}

export function useMediaUrl(media: Blob | string | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!(media instanceof Blob)) return;
    const objectUrl = URL.createObjectURL(media);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [media]);
  return media instanceof Blob ? url : (media ?? "");
}
