import React, { useState, useEffect, useCallback } from 'react';
import { Box, Text, useInput, useApp } from 'ink';
import open from 'open';
import type { Job, JobStatus } from '../types.js';
import * as db from '../db/index.js';

// ── Colours ──────────────────────────────────────────────────────────────────

function scoreColor(score: number | null): string {
  if (score === null) return 'gray';
  if (score >= 80) return 'green';
  if (score >= 60) return 'yellow';
  return 'red';
}

function statusColor(status: JobStatus): string {
  const map: Record<JobStatus, string> = {
    new: 'white',
    analyzed: 'cyan',
    applied: 'blue',
    interview: 'magenta',
    offer: 'green',
    rejected: 'red',
    skipped: 'gray',
  };
  return map[status] ?? 'white';
}

function scoreBar(score: number | null): string {
  if (score === null) return '──────────';
  const filled = Math.round((score / 100) * 10);
  return '●'.repeat(filled) + '○'.repeat(10 - filled);
}

// ── Types ────────────────────────────────────────────────────────────────────

type View = 'list' | 'detail' | 'status_picker';

const STATUS_OPTIONS: JobStatus[] = ['new', 'analyzed', 'applied', 'interview', 'rejected', 'offer', 'skipped'];
const FILTER_OPTIONS = ['all', 'new', 'analyzed', 'applied', 'interview', 'rejected', 'offer', 'skipped'];

// ── Sub-components ────────────────────────────────────────────────────────────

function Header({ jobCount, filter }: { jobCount: number; filter: string }) {
  return (
    <Box borderStyle="single" borderColor="cyan" paddingX={1} marginBottom={0}>
      <Text bold color="cyan">CAREER AI  </Text>
      <Text color="white">{jobCount} jobs  </Text>
      <Text color="gray">filter: </Text>
      <Text color="yellow">{filter}  </Text>
      <Text color="gray">  [r]efresh  [f]ilter  [q]uit</Text>
    </Box>
  );
}

function JobRow({ job, isSelected }: { job: Job; isSelected: boolean }) {
  const score = job.score !== null ? String(job.score).padStart(3) : ' — ';
  const company = job.company_name.slice(0, 16).padEnd(16);
  const title = job.title.slice(0, 32).padEnd(32);
  const status = job.status.padEnd(10);

  return (
    <Box>
      <Text backgroundColor={isSelected ? 'blue' : undefined} color={isSelected ? 'white' : undefined}>
        {isSelected ? '▶ ' : '  '}
      </Text>
      <Text color={scoreColor(job.score)} backgroundColor={isSelected ? 'blue' : undefined}>
        [{score}]{' '}
      </Text>
      <Text bold={isSelected} backgroundColor={isSelected ? 'blue' : undefined}>
        {company}{' '}
      </Text>
      <Text backgroundColor={isSelected ? 'blue' : undefined}>
        {title}{' '}
      </Text>
      <Text color={statusColor(job.status)} backgroundColor={isSelected ? 'blue' : undefined}>
        {status}
      </Text>
    </Box>
  );
}

function DetailView({ job, onBack }: { job: Job; onBack: () => void }) {
  let analysis: import('../types.js').AnalysisResult | null = null;
  try {
    if (job.analysis) analysis = JSON.parse(job.analysis);
  } catch { /* ignore */ }

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box marginBottom={1}>
        <Text color="gray">← [Esc] Back   </Text>
        <Text bold color="cyan">{job.title}</Text>
        <Text color="gray"> @ {job.company_name}   </Text>
        <Text color="gray">ID: {job.id}</Text>
      </Box>

      <Box marginBottom={1}>
        <Text>Score: </Text>
        <Text color={scoreColor(job.score)} bold>
          {job.score !== null ? `${job.score}/100` : 'not analyzed'}
        </Text>
        {job.score !== null && (
          <Text color={scoreColor(job.score)}> {scoreBar(job.score)}  </Text>
        )}
        <Text>Status: </Text>
        <Text color={statusColor(job.status)} bold>{job.status}</Text>
        {job.applied_at && <Text color="gray">  Applied: {job.applied_at.slice(0, 10)}</Text>}
      </Box>

      {analysis && (
        <>
          <Box marginBottom={1}>
            <Text bold>Recommendation: </Text>
            <Text
              bold
              color={analysis.recommendation === 'Apply' ? 'green' : analysis.recommendation === 'Maybe' ? 'yellow' : 'red'}
            >
              {analysis.recommendation}
            </Text>
          </Box>

          <Text bold color="green">STRENGTHS</Text>
          {analysis.strengths.map((s, i) => (
            <Text key={i} color="green">  ✓ {s}</Text>
          ))}

          <Box marginTop={1}>
            <Text bold color="yellow">GAPS</Text>
          </Box>
          {analysis.gaps.map((g, i) => (
            <Text key={i} color="yellow">  ⚠ {g}</Text>
          ))}

          {analysis.keywords_found.length > 0 && (
            <Box marginTop={1} flexDirection="column">
              <Text bold>Keywords found: </Text>
              <Text color="cyan">  {analysis.keywords_found.join(', ')}</Text>
            </Box>
          )}
          {analysis.keywords_missing.length > 0 && (
            <Box flexDirection="column">
              <Text bold>Keywords missing: </Text>
              <Text color="red">  {analysis.keywords_missing.join(', ')}</Text>
            </Box>
          )}

          <Box marginTop={1} flexDirection="column">
            <Text bold>Summary</Text>
            <Text color="gray">  {analysis.summary}</Text>
          </Box>
        </>
      )}

      {!analysis && (
        <Text color="gray" italic>Not yet analyzed. Run: career analyze {job.url}</Text>
      )}

      <Box marginTop={1}>
        <Text color="gray">URL: {job.url.slice(0, 80)}</Text>
      </Box>

      {job.tailored_resume_path && (
        <Box>
          <Text color="green">Resume: {job.tailored_resume_path}</Text>
        </Box>
      )}

      <Box marginTop={1} borderStyle="single" borderColor="gray" paddingX={1}>
        <Text color="gray">[Esc] Back  [o] Open URL  [u] Update Status  [t] Notes</Text>
      </Box>
    </Box>
  );
}

function StatusPicker({
  current,
  onSelect,
  onCancel,
}: {
  current: JobStatus;
  onSelect: (s: JobStatus) => void;
  onCancel: () => void;
}) {
  const [idx, setIdx] = useState(STATUS_OPTIONS.indexOf(current));

  useInput((input, key) => {
    if (key.upArrow) setIdx((i) => Math.max(0, i - 1));
    if (key.downArrow) setIdx((i) => Math.min(STATUS_OPTIONS.length - 1, i + 1));
    if (key.return) onSelect(STATUS_OPTIONS[idx]);
    if (key.escape || input === 'q') onCancel();
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={2} paddingY={1}>
      <Text bold color="yellow">Select new status:</Text>
      {STATUS_OPTIONS.map((s, i) => (
        <Box key={s}>
          <Text color={i === idx ? 'yellow' : undefined}>
            {i === idx ? '▶ ' : '  '}
          </Text>
          <Text color={statusColor(s)} bold={i === idx}>{s}</Text>
        </Box>
      ))}
    </Box>
  );
}

function FilterPicker({
  current,
  onSelect,
  onCancel,
}: {
  current: string;
  onSelect: (f: string) => void;
  onCancel: () => void;
}) {
  const [idx, setIdx] = useState(FILTER_OPTIONS.indexOf(current));

  useInput((input, key) => {
    if (key.upArrow) setIdx((i) => Math.max(0, i - 1));
    if (key.downArrow) setIdx((i) => Math.min(FILTER_OPTIONS.length - 1, i + 1));
    if (key.return) onSelect(FILTER_OPTIONS[idx]);
    if (key.escape || input === 'q') onCancel();
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={2} paddingY={1}>
      <Text bold color="cyan">Filter by status:</Text>
      {FILTER_OPTIONS.map((f, i) => (
        <Box key={f}>
          <Text color={i === idx ? 'cyan' : 'gray'}>
            {i === idx ? '▶ ' : '  '}{f}
          </Text>
        </Box>
      ))}
    </Box>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

export function Dashboard() {
  const { exit } = useApp();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [view, setView] = useState<View>('list');
  const [filter, setFilter] = useState('all');
  const [showFilter, setShowFilter] = useState(false);
  const [message, setMessage] = useState('');

  const loadJobs = useCallback(() => {
    const loaded = db.getJobs(filter === 'all' ? {} : { status: filter });
    setJobs(loaded);
    setSelectedIdx((i) => Math.min(i, Math.max(0, loaded.length - 1)));
  }, [filter]);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  const showMsg = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 3000);
  };

  useInput((input, key) => {
    if (showFilter) return; // FilterPicker handles its own input
    if (view === 'status_picker') return; // StatusPicker handles its own input

    if (view === 'detail') {
      if (key.escape) { setView('list'); return; }
      if (input === 'o') {
        const job = jobs[selectedIdx];
        if (job) open(job.url).catch(() => showMsg('Could not open browser'));
        return;
      }
      if (input === 'u') { setView('status_picker'); return; }
      return;
    }

    // List view
    if (input === 'q') { exit(); return; }
    if (input === 'r') { loadJobs(); showMsg('Refreshed'); return; }
    if (input === 'f') { setShowFilter(true); return; }
    if (key.upArrow) { setSelectedIdx((i) => Math.max(0, i - 1)); return; }
    if (key.downArrow) { setSelectedIdx((i) => Math.min(jobs.length - 1, i + 1)); return; }
    if (key.return) { if (jobs[selectedIdx]) setView('detail'); return; }
    if (input === 'u') { if (jobs[selectedIdx]) setView('status_picker'); return; }
    if (input === 'o') {
      const job = jobs[selectedIdx];
      if (job) open(job.url).catch(() => showMsg('Could not open browser'));
      return;
    }
  });

  const handleStatusSelect = (status: JobStatus) => {
    const job = jobs[selectedIdx];
    if (job) {
      db.updateJobStatus(job.id, status);
      showMsg(`Status updated → ${status}`);
      loadJobs();
    }
    setView(view === 'status_picker' ? 'list' : view);
    if (view === 'status_picker' && jobs[selectedIdx]) setView('detail');
  };

  const stats = db.getStats();

  if (showFilter) {
    return (
      <Box flexDirection="column">
        <FilterPicker
          current={filter}
          onSelect={(f) => { setFilter(f); setShowFilter(false); }}
          onCancel={() => setShowFilter(false)}
        />
      </Box>
    );
  }

  if (view === 'status_picker') {
    const job = jobs[selectedIdx];
    return (
      <Box flexDirection="column">
        {job && (
          <StatusPicker
            current={job.status}
            onSelect={handleStatusSelect}
            onCancel={() => setView('list')}
          />
        )}
      </Box>
    );
  }

  if (view === 'detail') {
    const job = jobs[selectedIdx];
    if (!job) { setView('list'); return null; }
    return <DetailView job={job} onBack={() => setView('list')} />;
  }

  // List view
  return (
    <Box flexDirection="column">
      <Header jobCount={jobs.length} filter={filter} />

      <Box paddingX={1}>
        <Text color="gray">
          {'  '}
          {'[Score]'.padEnd(8)}
          {'Company'.padEnd(18)}
          {'Title'.padEnd(34)}
          {'Status'}
        </Text>
      </Box>

      {jobs.length === 0 ? (
        <Box paddingX={2} marginTop={1}>
          <Text color="gray">No jobs found. Run </Text>
          <Text color="cyan">career scan</Text>
          <Text color="gray"> to discover new openings.</Text>
        </Box>
      ) : (
        jobs.map((job, i) => (
          <JobRow key={job.id} job={job} isSelected={i === selectedIdx} />
        ))
      )}

      <Box borderStyle="single" borderColor="gray" paddingX={1} marginTop={1}>
        <Text color="gray">
          [↑↓] Navigate  [Enter] Detail  [u] Status  [o] Open URL  [f] Filter  [r] Refresh  [q] Quit
        </Text>
      </Box>

      <Box paddingX={1}>
        <Text color="gray">
          Total: {stats.total}  |  Applied: {stats.byStatus['applied'] ?? 0}  |  Interviews: {stats.byStatus['interview'] ?? 0}  |  Offers: {stats.byStatus['offer'] ?? 0}
        </Text>
        {stats.avgScore > 0 && <Text color="gray">  |  Avg score: {stats.avgScore}</Text>}
      </Box>

      {message && (
        <Box paddingX={1}>
          <Text color="green"> {message}</Text>
        </Box>
      )}
    </Box>
  );
}
