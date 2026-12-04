import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const execFileAsync = promisify(execFile);
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";
const PNGQUANT = process.env.PNGQUANT_PATH || "pngquant";

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".m4v"]);

export interface CompressedMedia {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  compressed: boolean;
}

function extensionOf(name: string): string {
  return path.extname(name || "").toLowerCase();
}

/**
 * 上传前的自动压缩：
 * - JPG/PNG：限制最长边 2560，JPEG 质量约 82，PNG 最高压缩
 * - MP4/MOV/M4V：限制到 720p，H.264 CRF 28，AAC 128k，faststart
 * - GIF/WebP/音频不做处理
 *
 * ffmpeg 不存在、转码失败或压缩后反而更大时，自动保留原文件。
 */
export async function compressMediaBuffer(
  buffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<CompressedMedia> {
  const ext = extensionOf(originalName);
  const isImage = IMAGE_EXTS.has(ext) && buffer.length > 200 * 1024;
  const isVideo = VIDEO_EXTS.has(ext) && buffer.length > 1024 * 1024;

  if (!isImage && !isVideo) {
    return { buffer, originalName, mimeType, compressed: false };
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kanle-compress-"));
  const input = path.join(tmpDir, `input${ext}`);
  const output = path.join(tmpDir, `output${ext}`);

  try {
    await fs.writeFile(input, buffer);

    const commonScale = isImage
      ? "scale='min(2560,iw)':'min(2560,ih)':force_original_aspect_ratio=decrease"
      : "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease";

    const args = isImage
      ? [
          "-hide_banner", "-loglevel", "error", "-y",
          "-i", input,
          "-frames:v", "1",
          "-vf", commonScale,
          ...(ext === ".png"
            ? ["-compression_level", "9"]
            : ["-q:v", "3"]),
          output,
        ]
      : [
          "-hide_banner", "-loglevel", "error", "-y",
          "-i", input,
          "-vf", commonScale,
          "-c:v", "libx264",
          "-preset", "veryfast",
          "-crf", "28",
          "-c:a", "aac",
          "-b:a", "128k",
          "-movflags", "+faststart",
          output,
        ];

    if (isImage && ext === ".png") {
      try {
        await execFileAsync(
          PNGQUANT,
          ["--quality=65-85", "--speed", "1", "--strip", "--force", "--output", output, input],
          { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
        );
      } catch {
        // pngquant 不存在时回退 ffmpeg PNG 压缩
        await execFileAsync(FFMPEG, args, {
          timeout: 60_000,
          maxBuffer: 4 * 1024 * 1024,
        });
      }
    } else {
      await execFileAsync(FFMPEG, args, {
        timeout: isVideo ? 300_000 : 60_000,
        maxBuffer: 4 * 1024 * 1024,
      });
    }

    const stat = await fs.stat(output);
    if (stat.size > 0 && stat.size < buffer.length) {
      const compressedBuffer = await fs.readFile(output);
      return {
        buffer: compressedBuffer,
        originalName,
        mimeType,
        compressed: true,
      };
    }
  } catch (err: any) {
    console.warn(`[compress] ${isVideo ? "video" : "image"} skip: ${err?.message || err}`);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }

  return { buffer, originalName, mimeType, compressed: false };
}
