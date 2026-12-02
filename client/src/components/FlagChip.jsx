/** Copy per docs/.claude/skills/ui-ux/SKILL.md's flag label table. */
const FLAG_INFO = {
  NO_LONGER_ON_CAMPUS: {
    label: 'No longer on campus',
    description: 'Records show this applicant is no longer on campus.',
  },
  HOURS_VARIES: {
    label: 'Hours vary (full day assumed)',
    description: "Shift was listed as 'varies'; treated as covering all three windows.",
  },
  SAME_LOT_ALL_CHOICES: {
    label: 'Same lot for every choice',
    description: 'Every preference listed the same lot.',
  },
  OVERCROWDING_RISK: {
    label: 'Near capacity',
    description: 'This lot is at or above 90% of general capacity in at least one window.',
  },
  NEEDS_DECISION: {
    label: 'Needs your decision',
    description: 'This outcome needs an administrator decision.',
  },
};

/** Icon + text label + description, never colour alone (CLAUDE.md, WCAG 1.4.1). */
export function FlagChip({ flag }) {
  const info = FLAG_INFO[flag] ?? { label: flag, description: '' };
  return (
    <span className="flag-chip">
      &#9873; {info.label}
      {info.description && <span className="visually-hidden"> — {info.description}</span>}
    </span>
  );
}
