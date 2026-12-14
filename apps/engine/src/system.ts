/**
 * Multi-tier hardware detection (GPU, VRAM, RAM, CPU, free disk space).
 * Never depends on `nvidia-smi` alone being in PATH: checks common NVIDIA
 * install paths and falls back to Windows CIM / display registry keys so
 * NVIDIA, AMD Radeon, Intel Arc/Iris, and CPU-only systems all report honestly.
 */
import { execFile } from "node:child_process";
import { statfs } from "node:fs/promises";
import { cpus, freemem, hostname, totalmem } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { SystemInfo } from "@kitsune/core";
import { ENGINE_HOME } from "./paths.js";

const execFileAsync = promisify(execFile);

async function probeNvidiaSmi(): Promise<{ gpu: string; vramGb: number | null } | null> {
  const bins =
    process.platform === "win32"
      ? [
          "nvidia-smi",
          "C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe",
          "C:\\Windows\\System32\\nvidia-smi.exe"
        ]
      : ["nvidia-smi"];
  for (const bin of bins) {
    try {
      const { stdout } = await execFileAsync(
        bin,
        ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
        { timeout: 4000 }
      );
      const firstLine = stdout.trim().split(/\r?\n/)[0] ?? "";
      const [name, mem] = firstLine.split(",");
      if (name?.trim()) {
        const mb = Number(mem?.trim());
        return {
          gpu: name.trim(),
          vramGb: Number.isFinite(mb) && mb > 0 ? Math.round((mb / 1024) * 10) / 10 : null
        };
      }
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

async function probeWindowsGpu(): Promise<{ gpu: string; vramGb: number | null } | null> {
  if (process.platform !== "win32") return null;
  const ps = [
    "$ErrorActionPreference='SilentlyContinue'",
    "$devs = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -and $_.Name -notmatch 'Microsoft Basic|Virtual|Remote|Indirect' }",
    "$regMem = @{}",
    "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' | ForEach-Object { if ($_.DriverDesc -and $_.'HardwareInformation.qwMemorySize') { $regMem[$_.DriverDesc] = [int64]$_.'HardwareInformation.qwMemorySize' } }",
    "$out = foreach ($d in $devs) { $bytes = if ($regMem.ContainsKey($d.Name)) { $regMem[$d.Name] } else { [int64]$d.AdapterRAM }; [pscustomobject]@{ name = $d.Name; vramGb = if ($bytes -gt 0) { [math]::Round($bytes / 1GB, 1) } else { $null } } }",
    "$out | ConvertTo-Json -Compress"
  ].join("; ");
  try {
    const { stdout } = await execFileAsync(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-Command", ps],
      { timeout: 6000 }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return null;
    const parsed = JSON.parse(trimmed) as
      | { name?: string; vramGb?: number | null }
      | { name?: string; vramGb?: number | null }[];
    const list = Array.isArray(parsed) ? parsed : [parsed];
    // Prefer discrete / highest VRAM GPU over integrated display adapter
    const sorted = list
      .filter((d) => d.name)
      .sort((a, b) => (b.vramGb ?? 0) - (a.vramGb ?? 0));
    const pick = sorted[0];
    if (pick?.name) return { gpu: pick.name, vramGb: pick.vramGb ?? null };
  } catch {
    /* ignore */
  }
  return null;
}

async function probeFreeDiskGb(dir: string): Promise<number | null> {
  try {
    const root = path.parse(path.resolve(dir)).root || dir;
    const st = await statfs(root);
    return Math.round(((Number(st.bavail) * Number(st.bsize)) / 1024 ** 3) * 10) / 10;
  } catch {
    return null;
  }
}

export async function detectSystemInfo(diskCheckDir = ENGINE_HOME): Promise<SystemInfo> {
  const gpuInfo = (await probeNvidiaSmi()) ?? (await probeWindowsGpu());
  const freeDiskGb = await probeFreeDiskGb(diskCheckDir);
  return {
    gpu: gpuInfo?.gpu ?? "Integrated / CPU-only",
    vramGb: gpuInfo?.vramGb ?? null,
    ramGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
    freeRamGb: Math.round((freemem() / 1024 ** 3) * 10) / 10,
    cpu: cpus()[0]?.model?.trim() || hostname(),
    cores: cpus().length,
    freeDiskGb,
    platform: `${process.platform}-${process.arch}`
  };
}
