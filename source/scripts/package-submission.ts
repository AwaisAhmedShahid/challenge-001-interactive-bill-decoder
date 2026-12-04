import { execFileSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { Level1BillSchema } from "../src/lib/schemas";

const EXCLUDED_SOURCE_ENTRIES = new Set([
  "node_modules",
  ".next",
  "out",
  ".cache",
  ".agents",
  ".env",
  ".env.local",
  "tsconfig.tsbuildinfo",
]);

function isExcludedSourceFile(name: string): boolean {
  if (EXCLUDED_SOURCE_ENTRIES.has(name)) return true;
  if (/^\.env\..*\.local$/.test(name)) return true;
  if (name === ".env" || name.endsWith(".zip")) return true;
  return false;
}

async function copyFilteredDir(src: string, dest: string) {
  await fsp.mkdir(dest, { recursive: true });
  const entries = await fsp.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (isExcludedSourceFile(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyFilteredDir(srcPath, destPath);
    } else if (entry.isFile()) {
      await fsp.copyFile(srcPath, destPath);
    }
  }
}

function validateOutputCSVs(outputDir: string): string[] {
  const issues: string[] = [];
  const l1Path = path.join(outputDir, "level1.csv");
  const l2Path = path.join(outputDir, "level2.csv");

  if (!fs.existsSync(l1Path)) {
    issues.push("Missing output/level1.csv (run `npm run generate:csvs`).");
  } else {
    const raw = fs.readFileSync(l1Path, "utf8");
    const rows = parse(raw, { columns: true, bom: true }) as Array<
      Record<string, string>
    >;
    const firstLine = raw.split(/\r?\n/)[0]?.replace(/^\uFEFF/, "").trim();
    if (firstLine !== "bill_id,json") {
      issues.push(
        `output/level1.csv header is "${firstLine}", expected "bill_id,json".`
      );
    }
    if (rows.length !== 10) {
      issues.push(
        `output/level1.csv has ${rows.length} rows, expected 10 rows.`
      );
    }
    rows.forEach((row, idx) => {
      if (!row.bill_id?.trim() || !row.json?.trim()) {
        issues.push(`output/level1.csv row ${idx + 1} has an empty cell.`);
        return;
      }
      if (/[\r\n]/.test(row.json)) {
        issues.push(
          `output/level1.csv row ${idx + 1} (${row.bill_id}) JSON contains line breaks.`
        );
      }
      try {
        const parsed = JSON.parse(row.json);
        const check = Level1BillSchema.safeParse(parsed);
        if (!check.success) {
          issues.push(
            `output/level1.csv row ${idx + 1} (${row.bill_id}) failed Level1BillSchema: ${check.error.issues[0]?.message}`
          );
        }
      } catch {
        issues.push(
          `output/level1.csv row ${idx + 1} (${row.bill_id}) has invalid JSON.`
        );
      }
    });
  }

  if (!fs.existsSync(l2Path)) {
    issues.push("Missing output/level2.csv (run `npm run generate:csvs`).");
  } else {
    const raw = fs.readFileSync(l2Path, "utf8");
    const rows = parse(raw, { columns: true, bom: true }) as Array<
      Record<string, string>
    >;
    const firstLine = raw.split(/\r?\n/)[0]?.replace(/^\uFEFF/, "").trim();
    if (firstLine !== "bill_id,question_id,question,answer") {
      issues.push(
        `output/level2.csv header is "${firstLine}", expected "bill_id,question_id,question,answer".`
      );
    }
    if (rows.length !== 120) {
      issues.push(
        `output/level2.csv has ${rows.length} rows, expected 120 rows.`
      );
    }
    rows.forEach((row, idx) => {
      if (
        !row.bill_id?.trim() ||
        !row.question_id?.trim() ||
        !row.question?.trim() ||
        !row.answer?.trim()
      ) {
        issues.push(`output/level2.csv row ${idx + 1} has an empty cell.`);
      }
    });
  }

  return issues;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const githubOnly = args.has("--github");
  const checkOnly = args.has("--check-only");

  const sourceDir = process.cwd();
  const repoRoot = path.resolve(sourceDir, "..");
  const outputDir = path.join(repoRoot, "output");
  const demoDir = path.join(repoRoot, "demo");

  console.log("=== Submission Preflight Check ===");
  const issues = validateOutputCSVs(outputDir);

  if (!fs.existsSync(path.join(sourceDir, "README.md"))) {
    issues.push("Missing source/README.md.");
  }
  if (!fs.existsSync(path.join(sourceDir, ".env.example"))) {
    issues.push("Missing source/.env.example.");
  }

  // Check demo video (optional bonus)
  let demoNotice = "demo/: empty (optional bonus +5 for >= 500 KB .mp4/.webm/.mov)";
  if (fs.existsSync(demoDir)) {
    const demoFiles = fs
      .readdirSync(demoDir)
      .filter((f) => /\.(mp4|webm|mov)$/i.test(f));
    if (demoFiles.length > 0) {
      const stat = fs.statSync(path.join(demoDir, demoFiles[0]));
      const kb = Math.round(stat.size / 1024);
      demoNotice = `demo/${demoFiles[0]} (${kb} KB)${stat.size < 500 * 1024 ? " — warning: under 500 KB bonus threshold" : ""}`;
    }
  }
  console.log(`Demo status: ${demoNotice}`);

  if (issues.length > 0) {
    console.error("\nPreflight issues found:");
    for (const issue of issues) {
      console.error(`  - ${issue}`);
    }
    if (checkOnly) {
      process.exit(1);
    }
    throw new Error(
      "Fix the preflight issues above before packaging your submission ZIP."
    );
  }

  console.log("All mandatory CSV & source checks passed!");
  if (checkOnly) return;

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "bill-submit-"));
  const zipName = githubOnly ? "your-submission-github.zip" : "your-submission.zip";
  const zipPath = path.join(repoRoot, zipName);

  try {
    await copyFilteredDir(outputDir, path.join(tmpDir, "output"));
    if (!githubOnly) {
      await copyFilteredDir(sourceDir, path.join(tmpDir, "source"));
    }
    if (fs.existsSync(demoDir)) {
      await copyFilteredDir(demoDir, path.join(tmpDir, "demo"));
    }

    if (fs.existsSync(zipPath)) {
      await fsp.unlink(zipPath);
    }

    if (process.platform === "win32") {
      const foldersToZip = githubOnly
        ? ["output", "demo"].filter((d) => fs.existsSync(path.join(tmpDir, d)))
        : ["output", "source", "demo"].filter((d) =>
            fs.existsSync(path.join(tmpDir, d))
          );
      const pathsArg = foldersToZip
        .map((f) => `'${path.join(tmpDir, f)}'`)
        .join(", ");
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          `Compress-Archive -Path ${pathsArg} -DestinationPath '${zipPath}' -Force`,
        ],
        { stdio: "inherit" }
      );
    } else {
      execFileSync("zip", ["-r", zipPath, "."], {
        cwd: tmpDir,
        stdio: "inherit",
      });
    }

    const sizeMb = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
    console.log(`\nCreated clean submission archive: ${zipPath} (${sizeMb} MB)`);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
