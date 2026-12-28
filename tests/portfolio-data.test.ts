import { describe, expect, it } from 'vitest';
import { snapshotExperience } from '../lib/portfolioSnapshot';
import { allProjects, experienceRecords, projectArchive, projectHighlights, unifiedPortfolioData } from '../portfolioData';

describe('unified portfolio record', () => {
  it('contains every unique current and archived project', () => {
    const sourceIds = new Set([...projectHighlights, ...projectArchive].map((project) => project.id));
    expect(new Set(allProjects.map((project) => project.id))).toEqual(sourceIds);
    expect(allProjects).toHaveLength(sourceIds.size);
    expect(unifiedPortfolioData.projects).toBe(allProjects);
  });

  it('keeps experience ordered and conventionally complete', () => {
    expect(experienceRecords.length).toBeGreaterThanOrEqual(5);
    expect(experienceRecords.every((record) => (
      record.role && record.organization && record.location && record.dateLabel && record.scope
    ))).toBe(true);
    // Responsibilities live outside the main bundle (lib/experienceResponsibilities.ts)
    // and join the records only in the MCP snapshot, which throws on a record
    // that has none, so a new record cannot ship to list_experience without them.
    expect(snapshotExperience().every((record) => record.responsibilities.length > 0)).toBe(true);
    expect(snapshotExperience().map((record) => record.id)).toEqual(experienceRecords.map((record) => record.id));
    // Churp and People's Association lead (Rahul, 2026-12-28, when the Abbott
    // contract ended); the rest sort by start date, newest first, so the
    // A*STAR attachment and STMicroelectronics follow them and Abbott comes below.
    expect(experienceRecords.slice(0, 4).map((record) => record.id)).toEqual(['career-churp-founding', 'career-pa-churp', 'career-astar-artc', 'career-stmicro-or']);
    const rest = experienceRecords.slice(2).map((record) => record.sortDate);
    expect(rest).toEqual([...rest].sort((a, b) => b.localeCompare(a)));
  });
});
