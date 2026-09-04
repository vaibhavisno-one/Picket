import { db } from "@picket/db";
import { logger } from "../utils/logger.js";
import type { ValidationResult } from "@picket/shared";
import { PatchValidator } from "./patch-validator.js";
import type { FilePatch } from "@picket/shared";
import { generateBranchName, generatePrTitle } from "@picket/shared";
import type { Octokit } from "@octokit/rest";
import { PicketMetrics } from "./metrics.js";

export type DeliveryMode = "notify-only" | "auto-pr";

export interface DeliveryDecision {
  requestedMode: DeliveryMode;
  effectiveMode: DeliveryMode;
  wasDowngraded: boolean;
  reason?: string;
  validatorResult?: ValidationResult | null;
}

export interface DeliverOptions {
  octokit?: Octokit;
  vendorName?: string;
  version?: string;
  breakingChange?: {
    id?: string;
    symbol: string;
    reason?: string;
    confidence?: number;
    classification?: string;
    oldSignature?: any;
    newSignature?: any;
    evidence?: { diff: string; changelogExcerpt: string };
  };
  codeLocations?: Array<{
    filePath: string;
    symbolPath: string;
    startLine: number;
    endLine: number;
    callSignature?: Record<string, unknown>;
  }>;
  /**
   * Skip GitHub creation even if octokit provided (for dry-run tests)
   */
  dryRun?: boolean;
}

function parseOwnerRepo(fullName: string): { owner: string; repo: string } {
  const parts = fullName.split("/");
  return { owner: parts[0] ?? "", repo: parts[1] ?? "" };
}

function stringifySignature(sig: any): string {
  if (!sig) return "";
  if (typeof sig === "string") return sig;
  if (typeof sig === "object" && sig !== null) {
    if ("signature" in sig && typeof (sig as any).signature === "string") return (sig as any).signature;
    try {
      return JSON.stringify(sig, null, 2);
    } catch {
      return String(sig);
    }
  }
  return String(sig);
}

function formatValidationReport(result: ValidationResult | null | undefined): string {
  if (!result) return "_No validation yet._";
  const icon = result.passed ? "✅" : "❌";
  const status = result.passed ? "PASSED" : "FAILED";
  const issues = result.issues?.length ? result.issues.map((i) => `- ${i}`).join("\n") : "- No issues.";
  return `${icon} **Validation ${status}**\n${issues}`;
}

export class DeliveryEngine {
  /**
   * Decide delivery mode with auto-downgrade per Phase 8.
   * If validation failed, force notify-only regardless of repo/installation setting.
   */
  static decideDeliveryMode(
    repo: { mode?: string | null; autoPrEnabled?: boolean | null } | null,
    validationResult: ValidationResult | null | undefined
  ): DeliveryDecision {
    const requested: DeliveryMode =
      repo?.autoPrEnabled && repo?.mode === "auto-pr" ? "auto-pr" : "notify-only";

    const effective = PatchValidator.getEffectiveDeliveryMode(requested, validationResult);
    const wasDowngraded = requested === "auto-pr" && effective === "notify-only";

    return {
      requestedMode: requested,
      effectiveMode: effective,
      wasDowngraded,
      reason: wasDowngraded
        ? `Auto-downgraded to notify-only: validation ${validationResult?.passed ? "passed" : "failed"} — ${validationResult?.issues.slice(0, 2).join("; ") || "validator issues"}`
        : undefined,
      validatorResult: validationResult ?? null,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // Body helpers (markdown)
  // ─────────────────────────────────────────────────────────────

  static buildIssueTitle(params: {
    vendor: string;
    version: string;
    symbol: string;
  }): string {
    // Keep short for GitHub searchability; include vendor+symbol+version
    return `[Picket] Breaking change: ${params.vendor} ${params.symbol} v${params.version}`;
  }

  static buildIssueBody(params: {
    vendor: string;
    version: string;
    breakingChange: { symbol: string; reason?: string; confidence?: number; classification?: string; oldSignature?: any; newSignature?: any; evidence?: { diff: string; changelogExcerpt: string } };
    patches: FilePatch[];
    codeLocations?: DeliverOptions["codeLocations"];
    repository?: { fullName: string };
    validationResult?: ValidationResult | null;
    wasDowngraded?: boolean;
    downgradeReason?: string;
    effectiveMode: DeliveryMode;
  }): string {
    const bc = params.breakingChange;
    const vendor = params.vendor;
    const version = params.version;
    const oldSig = stringifySignature(bc.oldSignature);
    const newSig = stringifySignature(bc.newSignature);
    const locations = params.codeLocations ?? [];
    const patches = params.patches;

    const affectedSection = locations.length
      ? locations.map((l) => `- \`${l.filePath}:${l.startLine}-${l.endLine}\` — \`${l.symbolPath}\` ${l.callSignature ? `callSignature: \`${JSON.stringify(l.callSignature).slice(0, 120)}\`` : ""}`).join("\n")
      : patches.length
        ? patches.map((p) => `- \`${p.filePath}\` (patched)`).join("\n")
        : "_No code_locations matched — fallback scan used._";

    const patchSection = patches.length
      ? patches
          .map((p) => {
            const diff = p.unifiedDiff ?? "";
            // Ensure diff is inside code fence and truncated if huge
            const truncated = diff.length > 8000 ? diff.slice(0, 8000) + "\n... (truncated)" : diff;
            return `#### \`${p.filePath}\`\n\`\`\`diff\n${truncated}\n\`\`\``;
          })
          .join("\n\n")
      : "_No patches generated — manual migration required._";

    const downgradeBanner = params.wasDowngraded
      ? `> ⚠️ **Auto-downgraded to notify-only** — validation failed, so Picket did not open a PR. Fix the issues below or re-run.\n> ${params.downgradeReason ?? ""}\n\n`
      : "";

    const evidenceDiff = bc.evidence?.diff ? `\n\n**Evidence diff:**\n\`\`\`diff\n${bc.evidence.diff.slice(0, 2000)}\n\`\`\`` : "";
    const changelog = bc.evidence?.changelogExcerpt ? `\n\n**Changelog excerpt:**\n> ${bc.evidence.changelogExcerpt.slice(0, 1000).replace(/\n/g, "\n> ")}` : "";

    return [
      downgradeBanner + `## 🚨 Breaking Change Detected`,
      ``,
      `**Vendor:** \`${vendor}\`  **Version:** \`${version}\`  **Symbol:** \`${bc.symbol}\``,
      bc.classification ? `**Classification:** \`${bc.classification}\`  **Confidence:** \`${bc.confidence ?? "?"}\`` : null,
      bc.reason ? `**Reason:** ${bc.reason}` : null,
      oldSig || newSig ? `**Signature:** Old \`${oldSig || "(removed)"}\` → New \`${newSig || "(unknown)"}\`` : null,
      evidenceDiff,
      changelog,
      ``,
      `### Affected Files`,
      affectedSection,
      ``,
      `### Proposed Patch`,
      `<details><summary>View patch (${patches.length} file(s)) — click to expand</summary>`,
      ``,
      patchSection,
      ``,
      `</details>`,
      ``,
      `### Validation Report`,
      formatValidationReport(params.validationResult),
      ``,
      `### Explanation`,
      patches.length ? `Picket generated ${patches.length} patch(es) for \`${bc.symbol}\`. Review the diff above — formatting and surrounding context were preserved. Tests should still pass.` : `No automatic patch was generated. See the breaking change description and manually migrate the affected call sites.`,
      ``,
      `### Next Steps`,
      `- Review the proposed patch`,
      `- Apply it locally and run \`tsc --noEmit\` / \`pyright\` and your test suite`,
      `- Upgrade to auto-PR: set your repo mode to **auto-pr** (requires Picket app settings). You'll get a branch \`picket/fix-${vendor}-${version}-<sha>\` with this patch committed.`,
      `- Comment \`picket:ignore ${bc.symbol}\` to silence future notices for this symbol.`,
      ``,
      `---`,
      `*Picket — notify-only by default, auto-PR opt-in. Human review required before merge. Delivered in \`${params.effectiveMode}\` mode.*`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  static buildPRBody(params: {
    vendor: string;
    version: string;
    breakingChange: { symbol: string; reason?: string; confidence?: number; classification?: string; oldSignature?: any; newSignature?: any; evidence?: { diff: string; changelogExcerpt: string } };
    patches: FilePatch[];
    codeLocations?: DeliverOptions["codeLocations"];
    validationResult?: ValidationResult | null;
    wasDowngraded?: boolean;
  }): string {
    const bc = params.breakingChange;
    const oldSig = stringifySignature(bc.oldSignature);
    const newSig = stringifySignature(bc.newSignature);
    const patches = params.patches;
    const locations = params.codeLocations ?? [];

    const affected = locations.length
      ? locations.map((l) => `- \`${l.filePath}:${l.startLine}-${l.endLine}\` — \`${l.symbolPath}\``).join("\n")
      : patches.map((p) => `- \`${p.filePath}\``).join("\n");

    const patchSummary = patches.map((p) => `#### \`${p.filePath}\`\n\`\`\`diff\n${(p.unifiedDiff ?? "").slice(0, 6000)}\n\`\`\``).join("\n\n");

    return [
      `## 🤖 Picket Auto-Fix: ${params.vendor} v${params.version} — \`${bc.symbol}\``,
      ``,
      params.wasDowngraded ? `> ⚠️ Originally requested auto-PR but validation failed — this PR is still opened for review but labeled \`picket:needs-review\`.` : ``,
      bc.reason ? `**Reason:** ${bc.reason}` : null,
      bc.classification ? `**Classification:** \`${bc.classification}\` (confidence \`${bc.confidence ?? "?"}\`)` : null,
      oldSig || newSig ? `**Signature:** \`${oldSig || "(removed)"}\` → \`${newSig || "(unknown)"}\`` : null,
      bc.evidence?.diff ? `**Evidence:** \`\`\`diff\n${bc.evidence.diff.slice(0, 1200)}\n\`\`\`` : null,
      ``,
      `### Affected Files`,
      affected || "_No locations indexed — full scan used._",
      ``,
      `### Changes in this PR`,
      `<details><summary>View patches (${patches.length} file(s))</summary>`,
      ``,
      patchSummary || "_No patches_",
      ``,
      `</details>`,
      ``,
      `### Validation Report`,
      formatValidationReport(params.validationResult),
      ``,
      `### Test Plan`,
      `- [ ] \`tsc --noEmit\` / \`pyright\` passes`,
      `- [ ] Repo test suite passes (\`npm test\` / \`pytest\`)`,
      `- [ ] Manually verify affected call sites behave as expected with \`${params.vendor}@${params.version}\``,
      `- [ ] Check not to have deleted tests or added \`@ts-ignore\` / broad catches (validator flagged if so)`,
      ``,
      `### Checklist for Reviewer`,
      `- [ ] Patch addresses the breaking change (renamed params, migrated symbols)`,
      `- [ ] No unrelated changes`,
      `- [ ] Ready to merge when tests pass`,
      ``,
      `---`,
      `*Generated by Picket FixGenerator + PatchValidator. Label: \`picket:auto-fix\`. Comment \`picket:ignore ${bc.symbol}\` to silence.*`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  // ─────────────────────────────────────────────────────────────
  // Mode switching — repo & installation
  // ─────────────────────────────────────────────────────────────

  static async updateRepositoryMode(
    repositoryId: string,
    input: { mode: DeliveryMode; autoPrEnabled?: boolean }
  ): Promise<{ id: string; mode: string; autoPrEnabled: boolean }> {
    const repo = await db.repository.findUnique({ where: { id: repositoryId } });
    if (!repo) throw new Error(`Repository ${repositoryId} not found`);
    if (!["notify-only", "auto-pr"].includes(input.mode)) throw new Error(`Invalid mode ${input.mode}`);

    const autoPrEnabled = input.autoPrEnabled ?? input.mode === "auto-pr";

    const updated = await db.repository.update({
      where: { id: repositoryId },
      data: { mode: input.mode, autoPrEnabled },
    });

    try {
      await db.auditLog.create({
        data: {
          repositoryId,
          event: "repository_mode_changed",
          level: "info",
          message: `Repository ${repo.fullName} mode changed ${repo.mode} -> ${input.mode} (autoPrEnabled=${autoPrEnabled})`,
          metadata: { repositoryId, from: { mode: repo.mode, autoPrEnabled: repo.autoPrEnabled }, to: { mode: input.mode, autoPrEnabled } } as any,
        },
      });
    } catch {}

    logger.info({ repositoryId, mode: input.mode, autoPrEnabled }, "Repository mode updated");
    return { id: updated.id, mode: updated.mode, autoPrEnabled: updated.autoPrEnabled };
  }

  static async updateInstallationMode(
    installationId: string,
    input: { mode: DeliveryMode; autoPrEnabled?: boolean }
  ): Promise<{ id: string; mode: string; autoPrEnabled: boolean }> {
    const settings = await db.installationSettings.findUnique({ where: { installationId } });
    if (!settings) throw new Error(`InstallationSettings for ${installationId} not found`);
    if (!["notify-only", "auto-pr"].includes(input.mode)) throw new Error(`Invalid mode ${input.mode}`);
    const autoPrEnabled = input.autoPrEnabled ?? input.mode === "auto-pr";
    const updated = await db.installationSettings.update({
      where: { installationId },
      data: { mode: input.mode, autoPrEnabled },
    });
    try {
      await db.auditLog.create({
        data: {
          installationId,
          event: "installation_mode_changed",
          level: "info",
          message: `Installation ${installationId} mode changed ${settings.mode} -> ${input.mode}`,
          metadata: { installationId, from: { mode: settings.mode, autoPrEnabled: settings.autoPrEnabled }, to: { mode: input.mode, autoPrEnabled } } as any,
        },
      });
    } catch {}
    logger.info({ installationId, mode: input.mode, autoPrEnabled }, "Installation mode updated");
    return { id: updated.id, mode: updated.mode, autoPrEnabled: updated.autoPrEnabled };
  }

  // ─────────────────────────────────────────────────────────────
  // GitHub API helpers — Issue & PR
  // ─────────────────────────────────────────────────────────────

  private static async findExistingIssue(
    octokit: Octokit,
    owner: string,
    repo: string,
    title: string
  ): Promise<{ number: number; html_url: string } | null> {
    try {
      // Use search API if available, otherwise listForRepo filter
      // Try searching via issues.listForRepo with state open + title match
      const { data: issues } = await octokit.rest.issues.listForRepo({
        owner,
        repo,
        state: "open",
        per_page: 100,
      });
      const match = (issues as any[]).find((iss: any) => iss.title === title);
      if (match) return { number: match.number, html_url: match.html_url };
      return null;
    } catch (err: any) {
      logger.debug({ error: err.message }, "Failed to search existing issues (idempotency check)");
      return null;
    }
  }

  private static async findExistingPRForBranch(
    octokit: Octokit,
    owner: string,
    repo: string,
    branch: string
  ): Promise<{ number: number; html_url: string } | null> {
    try {
      const { data: pulls } = await octokit.rest.pulls.list({
        owner,
        repo,
        state: "open",
        head: `${owner}:${branch}`,
        per_page: 20,
      } as any);
      if ((pulls as any[]).length > 0) {
        const pr = (pulls as any[])[0];
        return { number: pr.number, html_url: pr.html_url };
      }
      return null;
    } catch (err: any) {
      logger.debug({ error: err.message, branch }, "Failed to search existing PRs");
      return null;
    }
  }

  private static async createGitHubIssue(
    octokit: Octokit,
    owner: string,
    repo: string,
    title: string,
    body: string
  ): Promise<{ number: number; html_url: string }> {
    // Idempotency: check existing open issue with same title
    const existing = await DeliveryEngine.findExistingIssue(octokit, owner, repo, title);
    if (existing) {
      logger.info({ owner, repo, title, issue_number: existing.number }, "Issue with same title already exists (idempotent) — returning existing");
      return existing;
    }

    const { data: issue } = await octokit.rest.issues.create({
      owner,
      repo,
      title,
      body,
      labels: ["picket:breaking-change"],
    } as any);

    // Try to ensure label exists; if creation fails due to missing label, retry without? But most repos allow create.
    const anyIssue: any = issue;
    return { number: anyIssue.number, html_url: anyIssue.html_url };
  }

  private static async createGitHubPRWithPatches(
    octokit: Octokit,
    owner: string,
    repo: string,
    baseBranch: string,
    branchName: string,
    patches: FilePatch[],
    commitMessage: string,
    prTitle: string,
    prBody: string
  ): Promise<{ number: number; html_url: string; branch: string }> {
    // Idempotency: if PR already open for this branch, return it
    const existingPR = await DeliveryEngine.findExistingPRForBranch(octokit, owner, repo, branchName);
    if (existingPR) {
      logger.info({ branch: branchName, pr_number: existingPR.number }, "PR already exists for branch (idempotent)");
      return { number: existingPR.number, html_url: existingPR.html_url, branch: branchName };
    }

    // Ensure branch doesn't already exist with same name but no PR (reuse check)
    let baseCommitSha: string;
    let baseTreeSha: string;
    try {
      const { data: branchData } = await octokit.rest.repos.getBranch({ owner, repo, branch: baseBranch });
      baseCommitSha = (branchData as any).commit.sha;
      // Try to get tree sha via git.getCommit for accuracy
      try {
        const { data: commitData } = await octokit.rest.git.getCommit({ owner, repo, commit_sha: baseCommitSha });
        baseTreeSha = (commitData as any).tree.sha;
      } catch {
        // Fallback to branch's commit.commit.tree.sha if available
        baseTreeSha = (branchData as any).commit?.commit?.tree?.sha ?? (branchData as any).commit?.tree?.sha;
        if (!baseTreeSha) throw new Error("Cannot determine base tree SHA");
      }
    } catch (err: any) {
      logger.error({ error: err.message, owner, repo, baseBranch }, "Failed to get base branch SHA");
      throw new Error(`Failed to get base branch ${baseBranch}: ${err.message}`);
    }

    // Check if target branch already exists — if so, update it rather than fail
    let branchExists = false;
    try {
      await octokit.rest.git.getRef({ owner, repo, ref: `heads/${branchName}` });
      branchExists = true;
    } catch {
      branchExists = false;
    }

    // Create blobs for each patch
    const treeEntries: Array<{ path: string; mode: "100644"; type: "blob"; sha: string }> = [];
    for (const patch of patches) {
      if (!patch.newContent) {
        logger.warn({ filePath: patch.filePath }, "Skipping patch with empty newContent for PR");
        continue;
      }
      const { data: blob } = await octokit.rest.git.createBlob({
        owner,
        repo,
        content: Buffer.from(patch.newContent, "utf-8").toString("base64"),
        encoding: "base64",
      } as any);
      treeEntries.push({ path: patch.filePath, mode: "100644", type: "blob", sha: (blob as any).sha });
    }

    if (treeEntries.length === 0) {
      throw new Error("No valid patches to commit (all newContent empty)");
    }

    const { data: newTree } = await octokit.rest.git.createTree({
      owner,
      repo,
      base_tree: baseTreeSha,
      tree: treeEntries as any,
    } as any);

    const { data: newCommit } = await octokit.rest.git.createCommit({
      owner,
      repo,
      message: commitMessage,
      tree: (newTree as any).sha,
      parents: [baseCommitSha],
    } as any);

    const newCommitSha = (newCommit as any).sha;

    if (!branchExists) {
      await octokit.rest.git.createRef({
        owner,
        repo,
        ref: `refs/heads/${branchName}`,
        sha: newCommitSha,
      } as any);
    } else {
      await octokit.rest.git.updateRef({
        owner,
        repo,
        ref: `heads/${branchName}`,
        sha: newCommitSha,
        force: true,
      } as any);
    }

    // Create PR
    const { data: pr } = await octokit.rest.pulls.create({
      owner,
      repo,
      title: prTitle,
      head: branchName,
      base: baseBranch,
      body: prBody,
    } as any);

    const prAny: any = pr;
    // Add label — best effort, ignore if repo has no label
    try {
      await octokit.rest.issues.addLabels({
        owner,
        repo,
        issue_number: prAny.number,
        labels: ["picket:auto-fix"],
      } as any);
    } catch (err: any) {
      logger.debug({ error: err.message, pr_number: prAny.number }, "Failed to add PR label (ignoring)");
    }

    return { number: prAny.number, html_url: prAny.html_url, branch: branchName };
  }

  // ─────────────────────────────────────────────────────────────
  // Delivery orchestration — DB + optional GitHub
  // ─────────────────────────────────────────────────────────────

  /**
   * Create a Delivery record (DB) and optionally create GitHub Issue or PR.
   * Idempotent: if delivery already exists for this fix+repo, return existing.
   * If octokit provided, will attempt to create Issue/PR unless dryRun.
   */
  static async createDelivery(
    proposedFixId: string,
    repositoryId: string,
    validationResult: ValidationResult | null,
    explicitMode?: DeliveryMode,
    opts: DeliverOptions = {}
  ): Promise<{ id: string; mode: DeliveryMode; wasDowngraded: boolean; githubIssueNumber?: number; githubPrNumber?: number; githubUrl?: string; status: string }> {
    const repo = await db.repository.findUnique({ where: { id: repositoryId } });
    const decision = explicitMode
      ? {
          requestedMode: explicitMode,
          effectiveMode: PatchValidator.getEffectiveDeliveryMode(explicitMode, validationResult),
          wasDowngraded: explicitMode === "auto-pr" && PatchValidator.getEffectiveDeliveryMode(explicitMode, validationResult) === "notify-only",
          validatorResult: validationResult,
        } as DeliveryDecision
      : DeliveryEngine.decideDeliveryMode(repo, validationResult);

    const fix = await db.proposedFix.findUnique({
      where: { id: proposedFixId },
      include: { breakingChange: true },
    });
    if (!fix) throw new Error(`ProposedFix ${proposedFixId} not found`);

    // Idempotency: if delivery already exists for this fix+repo, return existing (DB-level guard)
    const existing = await db.delivery.findFirst({
      where: { fixId: proposedFixId, repositoryId },
    });
    if (existing) {
      logger.info({ deliveryId: existing.id, fixId: proposedFixId }, "Delivery already exists (idempotent)");
      // If existing already has GitHub numbers and caller provided octokit, we still return existing without duplicate GitHub call
      return {
        id: existing.id,
        mode: existing.mode as DeliveryMode,
        wasDowngraded: decision.wasDowngraded,
        githubIssueNumber: existing.githubIssueNumber ?? undefined,
        githubPrNumber: existing.githubPrNumber ?? undefined,
        githubUrl: existing.githubUrl ?? undefined,
        status: existing.status,
      };
    }

    // Also idempotency at breakingChange+repo level (in case same breakingChange generates multiple fixes with different IDs due to re-run)
    // Check if any delivery exists for this repository where fix's breakingChangeId matches via join, to avoid duplicate issues for same symbol
    // We query ProposedFix for same breakingChangeId + repositoryId and join to Delivery
    try {
      const dupByBreakingChange = await db.delivery.findFirst({
        where: {
          repositoryId,
          fix: { breakingChangeId: (fix as any).breakingChangeId },
        },
        include: { fix: true },
      });
      if (dupByBreakingChange) {
        logger.info(
          { existingDeliveryId: dupByBreakingChange.id, breakingChangeId: (fix as any).breakingChangeId, repositoryId },
          "Delivery for same breakingChange already exists in this repo — deduplicating (idempotent by breakingChange)"
        );
        return {
          id: dupByBreakingChange.id,
          mode: dupByBreakingChange.mode as DeliveryMode,
          wasDowngraded: decision.wasDowngraded,
          githubIssueNumber: dupByBreakingChange.githubIssueNumber ?? undefined,
          githubPrNumber: dupByBreakingChange.githubPrNumber ?? undefined,
          githubUrl: dupByBreakingChange.githubUrl ?? undefined,
          status: dupByBreakingChange.status,
        };
      }
    } catch (err: any) {
      // Non-fatal — continue to create new delivery if dedup query fails (e.g., missing relation)
      logger.debug({ error: err.message }, "BreakingChange dedup check failed (ignoring)");
    }

    const delivery = await db.delivery.create({
      data: {
        fixId: proposedFixId,
        repositoryId,
        mode: decision.effectiveMode,
        status: "pending",
      },
    });

    // Audit log for downgrade / creation
    try {
      await db.auditLog.create({
        data: {
          repositoryId,
          event: decision.wasDowngraded ? "delivery_downgraded_to_notify_only" : "delivery_created",
          level: decision.wasDowngraded ? "warn" : "info",
          message: decision.wasDowngraded
            ? `Delivery ${delivery.id} downgraded to notify-only (requested ${decision.requestedMode}) due to validation failure`
            : `Delivery ${delivery.id} created with mode ${decision.effectiveMode} for fix ${proposedFixId}`,
          metadata: {
            fixId: proposedFixId,
            repositoryId,
            requestedMode: decision.requestedMode,
            effectiveMode: decision.effectiveMode,
            wasDowngraded: decision.wasDowngraded,
            validatorPassed: validationResult?.passed ?? null,
            reason: decision.reason,
          } as any,
        },
      });
    } catch (err: any) {
      logger.warn({ error: err.message }, "Failed to write delivery audit log");
    }

    logger.info(
      { deliveryId: delivery.id, fixId: proposedFixId, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded },
      "Delivery created"
    );

    // Phase 12: metrics — delivery mode distribution & detection latency (if release available)
    try {
      const vendorForMetrics = (opts.vendorName ?? (opts.breakingChange as any)?.vendor ?? "unknown") as string;
      PicketMetrics.incDelivery(decision.effectiveMode, vendorForMetrics);
      // Detection latency: if breakingChange has release date, compute hours from release to delivery
      const releaseAt = (fix.breakingChange as any)?.release?.releasedAt ?? (fix.breakingChange as any)?.createdAt;
      if (releaseAt) {
        const hours = (Date.now() - new Date(releaseAt).getTime()) / (1000 * 60 * 60);
        PicketMetrics.observeDetectionLatency(hours, vendorForMetrics);
      }
    } catch {}

    // If no octokit or dryRun, return pending without GitHub
    if (!opts.octokit || opts.dryRun) {
      return { id: delivery.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded, status: delivery.status };
    }

    // GitHub delivery — Issue vs PR
    if (!repo) {
      logger.warn({ repositoryId }, "Repository not found for GitHub delivery — leaving pending");
      return { id: delivery.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded, status: delivery.status };
    }

    const patches = (fix.patch as unknown as FilePatch[]) ?? [];
    // Resolve vendor/version for body — prefer opts, fallback to breakingChange/vendor lookup
    let vendorName = opts.vendorName ?? (opts.breakingChange as any)?.vendor ?? "unknown";
    const version = opts.version ?? (opts.breakingChange as any)?.version ?? (fix.breakingChange as any)?.version ?? "unknown";
    const symbol = opts.breakingChange?.symbol ?? (fix.breakingChange as any)?.symbol ?? "unknown";
    const bcForBody: DeliverOptions["breakingChange"] = opts.breakingChange ?? {
      symbol,
      reason: (fix.breakingChange as any)?.reason ?? "Breaking change detected",
      confidence: (fix.breakingChange as any)?.confidence,
      classification: (fix.breakingChange as any)?.classification,
      oldSignature: (fix.breakingChange as any)?.oldSignature,
      newSignature: (fix.breakingChange as any)?.newSignature,
      evidence: (fix.breakingChange as any)?.evidence,
      id: (fix as any).breakingChangeId,
    };

    // If vendor still unknown, try to infer from symbol
    if (vendorName === "unknown" && symbol) {
      const lower = symbol.toLowerCase();
      if (lower.includes("openai")) vendorName = "openai";
      else if (lower.includes("anthropic")) vendorName = "anthropic";
      else if (lower.includes("google") || lower.includes("gemini")) vendorName = "google-gemini";
    }

    const { owner, repo: repoName } = parseOwnerRepo(repo.fullName);
    if (!owner || !repoName) {
      logger.warn({ fullName: repo.fullName }, "Invalid repository fullName for GitHub delivery");
      return { id: delivery.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded, status: delivery.status };
    }

    try {
      if (decision.effectiveMode === "notify-only") {
        const title = DeliveryEngine.buildIssueTitle({ vendor: vendorName, version, symbol });
        const body = DeliveryEngine.buildIssueBody({
          vendor: vendorName,
          version,
          breakingChange: bcForBody as any,
          patches,
          codeLocations: opts.codeLocations,
          repository: { fullName: repo.fullName },
          validationResult,
          wasDowngraded: decision.wasDowngraded,
          downgradeReason: decision.reason,
          effectiveMode: decision.effectiveMode,
        });

        const issue = await DeliveryEngine.createGitHubIssue(opts.octokit, owner, repoName, title, body);
        const updated = await db.delivery.update({
          where: { id: delivery.id },
          data: {
            githubIssueNumber: issue.number,
            githubUrl: issue.html_url,
            status: "delivered",
          },
        });
        try {
          await db.auditLog.create({
            data: {
              repositoryId,
              event: "delivery_issue_created",
              level: "info",
              message: `GitHub Issue #${issue.number} created for fix ${proposedFixId}`,
              metadata: { fixId: proposedFixId, deliveryId: delivery.id, issue_number: issue.number, githubUrl: issue.html_url } as any,
            },
          });
        } catch {}
        logger.info({ deliveryId: delivery.id, issue_number: issue.number }, "GitHub Issue created");
        return { id: updated.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded, githubIssueNumber: issue.number, githubUrl: issue.html_url, status: updated.status };
      } else {
        // auto-pr
        const branchName = generateBranchName(vendorName as any, version, ((fix as any).breakingChangeId ?? proposedFixId).slice(0, 12));
        const prTitle = generatePrTitle(vendorName, version, symbol);
        const prBody = DeliveryEngine.buildPRBody({
          vendor: vendorName,
          version,
          breakingChange: bcForBody as any,
          patches,
          codeLocations: opts.codeLocations,
          validationResult,
          wasDowngraded: decision.wasDowngraded,
        });
        const commitMessage = `${prTitle}\n\nAutomated fix by Picket for ${symbol} (${vendorName}@${version})\nValidation: ${validationResult?.passed ? "passed" : "failed / downgraded"}\nFix: ${proposedFixId}`;

        const pr = await DeliveryEngine.createGitHubPRWithPatches(
          opts.octokit,
          owner,
          repoName,
          repo.defaultBranch,
          branchName,
          patches,
          commitMessage,
          prTitle,
          prBody
        );

        const updated = await db.delivery.update({
          where: { id: delivery.id },
          data: {
            githubPrNumber: pr.number,
            githubUrl: pr.html_url,
            status: "delivered",
          },
        });
        try {
          await db.auditLog.create({
            data: {
              repositoryId,
              event: "delivery_pr_created",
              level: "info",
              message: `GitHub PR #${pr.number} created on branch ${branchName} for fix ${proposedFixId}`,
              metadata: { fixId: proposedFixId, deliveryId: delivery.id, pr_number: pr.number, githubUrl: pr.html_url, branch: branchName } as any,
            },
          });
        } catch {}
        logger.info({ deliveryId: delivery.id, pr_number: pr.number, branch: branchName }, "GitHub PR created");
        return { id: updated.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded, githubPrNumber: pr.number, githubUrl: pr.html_url, status: updated.status };
      }
    } catch (err: any) {
      const msg = err.message ?? String(err);
      logger.error({ error: msg, deliveryId: delivery.id, mode: decision.effectiveMode }, "GitHub delivery failed");
      let updated: any = delivery;
      try {
        updated = await db.delivery.update({
          where: { id: delivery.id },
          data: { status: "failed", errorMessage: msg.slice(0, 1000) },
        });
      } catch {}
      try {
        await db.auditLog.create({
          data: {
            repositoryId,
            event: "delivery_github_failed",
            level: "error",
            message: `GitHub delivery failed for ${delivery.id}: ${msg.slice(0, 300)}`,
            metadata: { fixId: proposedFixId, deliveryId: delivery.id, mode: decision.effectiveMode, error: msg } as any,
          },
        });
      } catch {}
      return { id: (updated as any).id ?? delivery.id, mode: decision.effectiveMode, wasDowngraded: decision.wasDowngraded, status: "failed" };
    }
  }

  /**
   * Helper to get patches from ProposedFix and validate downgrade.
   * Now also supports optional octokit for GitHub delivery.
   */
  static async deliverFix(
    proposedFixId: string,
    explicitMode?: DeliveryMode,
    opts: DeliverOptions = {}
  ): Promise<{ deliveryId: string; mode: DeliveryMode; wasDowngraded: boolean; githubIssueNumber?: number; githubPrNumber?: number; githubUrl?: string; status: string }> {
    const fix = await db.proposedFix.findUnique({
      where: { id: proposedFixId },
      include: { repository: true, breakingChange: true },
    });
    if (!fix) throw new Error(`ProposedFix ${proposedFixId} not found`);

    const validatorResult = fix.validatorResult as unknown as ValidationResult | null;

    // If breakingChange info not supplied via opts, fill from fix
    const breakingChangeOpt = opts.breakingChange ?? {
      id: (fix as any).breakingChangeId,
      symbol: (fix.breakingChange as any)?.symbol ?? "unknown",
      reason: (fix.breakingChange as any)?.reason,
      confidence: (fix.breakingChange as any)?.confidence,
      classification: (fix.breakingChange as any)?.classification,
      oldSignature: (fix.breakingChange as any)?.oldSignature,
      newSignature: (fix.breakingChange as any)?.newSignature,
      evidence: (fix.breakingChange as any)?.evidence,
    };

    const { id: deliveryId, mode, wasDowngraded, githubIssueNumber, githubPrNumber, githubUrl, status } = await DeliveryEngine.createDelivery(
      proposedFixId,
      fix.repositoryId,
      validatorResult,
      explicitMode,
      { ...opts, breakingChange: breakingChangeOpt as any }
    );

    return { deliveryId, mode, wasDowngraded, githubIssueNumber, githubPrNumber, githubUrl, status };
  }

  /**
   * Deliver all pending deliveries for a repository — used for retry/backfill.
   */
  static async deliverPendingForRepository(
    repositoryId: string,
    octokit: Octokit,
    opts: { limit?: number } = {}
  ): Promise<Array<{ deliveryId: string; status: string }>> {
    const pendings = await db.delivery.findMany({
      where: { repositoryId, status: "pending" },
      take: opts.limit ?? 20,
      include: { fix: { include: { breakingChange: true } } as any },
    });
    const results: Array<{ deliveryId: string; status: string }> = [];
    for (const del of pendings) {
      const validatorResult = (del.fix as any).validatorResult as ValidationResult | null;
      const fixBreakingChange = (del.fix as any).breakingChange;
      try {
        const res = await DeliveryEngine.createDelivery(
          del.fixId,
          repositoryId,
          validatorResult,
          del.mode as DeliveryMode,
          {
            octokit,
            breakingChange: fixBreakingChange
              ? {
                  symbol: fixBreakingChange.symbol,
                  reason: fixBreakingChange.reason,
                  confidence: fixBreakingChange.confidence,
                  classification: fixBreakingChange.classification,
                  oldSignature: fixBreakingChange.oldSignature,
                  newSignature: fixBreakingChange.newSignature,
                  evidence: fixBreakingChange.evidence,
                  id: fixBreakingChange.id,
                }
              : undefined,
            dryRun: false,
          }
        );
        results.push({ deliveryId: res.id, status: res.status });
      } catch (err: any) {
        logger.error({ error: err.message, deliveryId: del.id }, "Failed to deliver pending delivery");
        results.push({ deliveryId: del.id, status: "failed" });
      }
    }
    return results;
  }
}

