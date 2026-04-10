import { promises as fs } from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { pool } from './pool.js';
import { computeTargetDate, normalizePhase } from '../utils/dates.js';

type SourceTask = {
  id: string;
  phase: string;
  activity: string;
  status: string;
  frequency: string;
  evidence_expected: string;
  remarks: string;
  responsible: string;
  policy_area: string;
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const policyAreas = [
  ['GEN', 'General ISMS'],
  ['ISP', 'Information Security Policy'],
  ['BCP', 'Business Continuity Policy'],
  ['AUP', 'Acceptable Use Policy'],
  ['ISR', 'Information Security Risk'],
  ['CRM', 'Crisis Management'],
  ['PMD', 'Policy & Procedure Management'],
  ['BRE', 'Business Requirements & Evaluation'],
  ['TRM', 'Third-Party Risk Management'],
  ['PCM', 'Physical & Environmental Controls'],
  ['UAM', 'User Access Management'],
  ['ISM', 'Incident Security Management'],
  ['VRM', 'Vital Records Management'],
  ['PDR', 'Policy Document Review'],
  ['PCA', 'Problem, CAPA & Audit'],
  ['BIM', 'Business Impact Management'],
  ['SRE', 'System Recovery'],
  ['RST', 'Recovery Strategy'],
  ['FUR', 'Failover & Recovery'],
  ['CRC', 'Crisis Communication'],
  ['DRT', 'Disaster Recovery Testing'],
  ['CDT', 'Contact Details & Call Tree'],
  ['EMR', 'Emergency Response'],
] as const;

const users = [
  { username: 'admin', fullName: 'Admin Account', email: 'admin@localhost', role: 'Admin' },
  { username: 'ummu', fullName: 'Ummu', email: 'ummu@localhost', role: 'IS Officer' },
  { username: 'shahu', fullName: 'Shahu', email: 'shahu@localhost', role: 'Team Member' },
  { username: 'farzad', fullName: 'Farzad', email: 'farzad@localhost', role: 'Team Member' },
  { username: 'aleef', fullName: 'Aleef', email: 'aleef@localhost', role: 'Team Member' },
  { username: 'auditor', fullName: 'Auditor Account', email: 'auditor@localhost', role: 'Auditor' },
] as const;

async function run() {
  const hash = await bcrypt.hash('ISMSteam2026!', env.BCRYPT_ROUNDS);

  for (const [code, name] of policyAreas) {
    await pool.query(
      `INSERT INTO policy_areas (code, name)
       VALUES ($1, $2)
       ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name`,
      [code, name],
    );
  }

  for (const user of users) {
    await pool.query(
      `INSERT INTO users (username, full_name, email, role, password_hash, must_change_password)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       ON CONFLICT (username) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           role = EXCLUDED.role,
           password_hash = EXCLUDED.password_hash,
           must_change_password = TRUE`,
      [user.username, user.fullName, user.email, user.role, hash],
    );
  }

  const assignedUsers = await pool.query<{ id: string; full_name: string }>(
    'SELECT id, full_name FROM users WHERE role IN ($1, $2, $3)',
    ['Admin', 'IS Officer', 'Team Member'],
  );
  const usersByName = new Map(assignedUsers.rows.map((row: { id: string; full_name: string }) => [row.full_name, row.id]));

  const data = JSON.parse(await fs.readFile(path.join(repoRoot, 'data.json'), 'utf8')) as SourceTask[];
  const phaseCounters = new Map<string, number>();
  const createdAt = `${env.APP_START_DATE}T00:00:00.000Z`;

  for (const task of data) {
    const phase = normalizePhase(task.phase);
    const phaseIndex = phaseCounters.get(phase) ?? 0;
    phaseCounters.set(phase, phaseIndex + 1);
    const evidenceExpected = task.evidence_expected
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const targetDate = computeTargetDate(env.APP_START_DATE, phase, phaseIndex, task.frequency);
    const responsibleUserId = usersByName.get(task.responsible) ?? usersByName.get('Ummu') ?? null;

    await pool.query(
      `INSERT INTO tasks (
          id,
          policy_area_code,
          phase,
          activity,
          status,
          frequency,
          target_date,
          responsible_user_id,
          remarks,
          evidence_expected,
          created_at,
          updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $11)
        ON CONFLICT (id) DO UPDATE
        SET policy_area_code = EXCLUDED.policy_area_code,
            phase = EXCLUDED.phase,
            activity = EXCLUDED.activity,
            status = EXCLUDED.status,
            frequency = EXCLUDED.frequency,
            target_date = EXCLUDED.target_date,
            responsible_user_id = EXCLUDED.responsible_user_id,
            remarks = EXCLUDED.remarks,
            evidence_expected = EXCLUDED.evidence_expected,
            created_at = EXCLUDED.created_at,
            updated_at = EXCLUDED.updated_at`,
      [
        task.id,
        task.policy_area,
        phase,
        task.activity,
        task.status,
        task.frequency,
        targetDate,
        responsibleUserId,
        task.remarks ?? '',
        JSON.stringify(evidenceExpected),
        createdAt,
      ],
    );
  }
}

run()
  .then(async () => {
    console.log('Seed complete');
    await pool.end();
  })
  .catch(async (error) => {
    console.error(error);
    await pool.end();
    process.exit(1);
  });
