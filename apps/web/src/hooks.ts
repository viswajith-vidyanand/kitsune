/** Hooks the screens share: teacher events, job polling. */
import { useEffect, useRef, useState } from "react";
import { engine, teacherEvents } from "./api/engine";
import type { JobSnapshot, TeacherEvent } from "@kitsune/core";

/** Subscribe to the teacher event stream; returns the latest event. */
export function useTeacherEvents(): TeacherEvent | null {
  const [latest, setLatest] = useState<TeacherEvent | null>(null);
  useEffect(() => teacherEvents(setLatest), []);
  return latest;
}

/** Poll a generation job until done. Conservative cadence per the skill. */
export function useJob(jobId: string | null): { job: JobSnapshot | null; error: string | null } {
  const [job, setJob] = useState<JobSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!jobId) return;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const j = await engine.job(jobId);
        if (!alive.current) return;
        setJob(j);
        if (!j.done) timer = window.setTimeout(tick, 10_000);
      } catch (e) {
        if (!alive.current) return;
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    void tick();
    return () => window.clearTimeout(timer);
  }, [jobId]);
  return { job, error };
}

/** One-shot fetch with loading/error state (screens wrap this). */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** re-run the fetch — for after a write (e.g. a newly attached document) */
  refresh: () => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fnRef
      .current()
      .then(
        (d) => alive && (setData(d), setError(null)),
        (e) => alive && setError(e instanceof Error ? e.message : String(e))
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [...deps, nonce]);
  return { data, loading, error, refresh: () => setNonce((n) => n + 1) };
}