import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';

const resolver = new Resolver();

// Risk matrix: severity, occurrence and detection are each scored 1-5.
// RPN = severity x occurrence x detection, classified the way a pharma QA
// team would put it in a deviation SOP.
const classify = (rpn, severity) => {
  if (severity >= 4 || rpn >= 100) return 'Critical';
  if (rpn >= 50) return 'Major';
  return 'Minor';
};

const SOP_STEPS = {
  Critical: [
    'Quarantine all affected batches and notify the QP within 24h',
    'Open a Level 1 investigation with a named lead and a 30-day timeline',
    'Collect retain samples and run confirmatory lab testing',
    'Assess market impact and decide on a recall assessment',
    'Root cause analysis (5-why or fishbone) with the production team',
    'CAPA with effectiveness check at 90 days',
  ],
  Major: [
    'Quarantine the affected batch and notify the production manager',
    'Open a Level 2 investigation with a 30-day timeline',
    'Review batch records and equipment logs for the affected window',
    'Root cause analysis with the production team',
    'CAPA with effectiveness check at 60 days',
  ],
  Minor: [
    'Record the deviation and attach supporting evidence',
    'Level 3 investigation within 10 working days',
    'Trend check against the last 12 months of deviations',
    'CAPA only if the trend shows a repeat',
  ],
};

const PATIENT_SAFETY = /(patient|adverse|recall|contaminat|sterility|potency|mix-?up|wrong (drug|label|strength))/i;

resolver.define('assess', async (req) => {
  const { issueKey, severity = 3, occurrence = 3, detection = 3 } = req.payload || {};
  if (!issueKey) throw new Error('issueKey is required');

  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,project,issuetype,created`
  );
  if (!res.ok) throw new Error(`Could not read ${issueKey}: ${res.status}`);
  const data = await res.json();
  const fields = data.fields || {};
  const description = typeof fields.description === 'string'
    ? fields.description
    : JSON.stringify(fields.description || '');
  const text = `${fields.summary || ''} ${description}`;

  const s = Number(severity);
  const o = Number(occurrence);
  const d = Number(detection);
  const rpn = s * o * d;
  const riskClass = classify(rpn, s);
  const safety = PATIENT_SAFETY.test(text);

  return {
    issue: {
      key: data.key,
      summary: fields.summary || '',
      projectKey: fields.project?.key || '',
      issueType: fields.issuetype?.name || '',
      created: fields.created || '',
      labels: fields.labels || [],
    },
    scores: { severity: s, occurrence: o, detection: d, rpn },
    riskClass,
    patientSafety: safety,
    steps: SOP_STEPS[riskClass],
    rationale:
      `Severity ${s} x Occurrence ${o} x Detection ${d} = RPN ${rpn}, a ${riskClass} deviation.` +
      (safety ? ' The text carries a patient-safety signal, so treat it as safety-relevant.' : ''),
  };
});

resolver.define('findSimilar', async (req) => {
  const { projectKey, keywords = [], currentKey } = req.payload || {};
  const terms = keywords.map((k) => String(k).trim()).filter((k) => k.length > 2).slice(0, 5);
  if (!projectKey || terms.length === 0) return { total: 0, issues: [], jql: '' };

  const clause = terms.map((t) => `summary ~ ${JSON.stringify(t)}`).join(' OR ');
  let jql = `project = ${JSON.stringify(projectKey)} AND (${clause})`;
  if (currentKey) jql += ` AND key != ${JSON.stringify(currentKey)}`;
  jql += ' ORDER BY created DESC';

  // The route tag encodes interpolated values for us, so pass the JQL raw.
  const res = await api.asUser().requestJira(
    route`/rest/api/3/search/jql?maxResults=10&fields=summary,status,created&jql=${jql}`
  );
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Search failed: ${res.status} ${detail.slice(0, 160)}`);
  }
  const data = await res.json();
  const issues = (data.issues || []).map((i) => ({
    key: i.key,
    summary: i.fields?.summary || '',
    status: i.fields?.status?.name || '',
    created: i.fields?.created || '',
  }));
  return { total: issues.length, issues, jql };
});

resolver.define('createCapa', async (req) => {
  const { projectKey, sourceKey, summary, riskClass, steps = [] } = req.payload || {};
  if (!projectKey || !summary) throw new Error('projectKey and summary are required');

  const description = [
    `Corrective and preventive action raised from ${sourceKey || 'a deviation'}.`,
    `Risk classification: ${riskClass || 'not scored'}.`,
    '',
    'Required steps:',
    ...steps.map((s) => `- ${s}`),
  ].join('\n');

  const res = await api.asUser().requestJira(route`/rest/api/2/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: projectKey },
        summary: `CAPA: ${summary}`.slice(0, 240),
        description,
        issuetype: { name: 'Task' },
      },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not create the CAPA issue: ${res.status} ${body.slice(0, 200)}`);
  }
  const created = await res.json();

  if (sourceKey) {
    await api.asUser().requestJira(route`/rest/api/2/issueLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: { name: 'Relates' },
        inwardIssue: { key: created.key },
        outwardIssue: { key: sourceKey },
      }),
    });
  }
  return { key: created.key };
});


// ---------------------------------------------------------------------------
// Rovo agent actions
//
// The Rovo agent "Deviation Triage" calls these three functions. An action
// handler receives the agent's request as a payload: the inputs the model
// filled in, plus the Jira context (project and work item the user is on).
// They return plain JSON that the agent then explains in the chat.
// ---------------------------------------------------------------------------

// Inputs can arrive in a few places depending on the runtime version, so read
// all of them and let the last one win.
const actionInput = (payload) => {
  const p = payload || {};
  return { ...(p.inputs || {}), ...(p.payload || {}), ...(p.parameters || {}) };
};

// The project and work item the user had open, when the agent passes context.
const actionContext = (payload) => {
  const ctx = payload?.context || {};
  return {
    projectKey: ctx?.jira?.projectKey || ctx?.extension?.project?.key || null,
    issueKey: ctx?.extension?.issue?.key || ctx?.jira?.issueKey || null,
  };
};

const ageInDays = (iso) => {
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86400000);
};

// Reads the fields the triage needs. asApp keeps working when the agent runs
// outside a single user's permission scope.
const readIssue = async (issueKey) => {
  const res = await api.asApp().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,project,issuetype,created,labels`
  );
  if (!res.ok) throw new Error(`Could not read ${issueKey}: ${res.status}`);
  return res.json();
};

const plainText = (description) =>
  typeof description === 'string' ? description : JSON.stringify(description || '');

// The same similarity search the panel uses, shared so the agent and the panel
// cannot drift apart.
const searchSimilar = async (projectKey, keywords, currentKey) => {
  const terms = (keywords || []).map((k) => String(k).trim()).filter((k) => k.length > 2).slice(0, 5);
  if (!projectKey || terms.length === 0) return { total: 0, issues: [], jql: '' };

  const clause = terms.map((t) => `summary ~ ${JSON.stringify(t)}`).join(' OR ');
  let jql = `project = ${JSON.stringify(projectKey)} AND (${clause})`;
  if (currentKey) jql += ` AND key != ${JSON.stringify(currentKey)}`;
  jql += ' ORDER BY created DESC';

  const res = await api.asApp().requestJira(
    route`/rest/api/3/search/jql?maxResults=10&fields=summary,status,created&jql=${jql}`
  );
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const data = await res.json();
  return {
    total: (data.issues || []).length,
    jql,
    issues: (data.issues || []).map((i) => ({
      key: i.key,
      summary: i.fields?.summary || '',
      status: i.fields?.status?.name || '',
      created: i.fields?.created || '',
      ageDays: ageInDays(i.fields?.created),
    })),
  };
};

const keywordsFromText = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 4);

// Job C: open deviations with their age, so late investigations stand out.
export const listDeviations = async (payload) => {
  const input = actionInput(payload);
  const ctx = actionContext(payload);
  const projectKey = input.projectKey || ctx.projectKey;
  if (!projectKey) {
    return { error: 'No project key. Pass a project key such as PQD, or open a work item first.' };
  }

  const jql = `project = ${JSON.stringify(projectKey)} AND statusCategory != Done ORDER BY created ASC`;
  const res = await api.asApp().requestJira(
    route`/rest/api/3/search/jql?maxResults=50&fields=summary,status,created,issuetype&jql=${jql}`
  );
  if (!res.ok) return { error: `Could not list ${projectKey} work items: ${res.status}` };
  const data = await res.json();

  const items = (data.issues || []).map((i) => ({
    key: i.key,
    summary: i.fields?.summary || '',
    status: i.fields?.status?.name || '',
    created: i.fields?.created || '',
    ageDays: ageInDays(i.fields?.created),
  }));

  return {
    projectKey,
    count: items.length,
    // The SOP windows, so the agent does not have to remember them.
    windows: { Minor: '10 working days', Major: '30 calendar days', Critical: '30 calendar days' },
    items,
  };
};

// Job A: score one deviation the same way the panel does.
export const scoreDeviation = async (payload) => {
  const input = actionInput(payload);
  const ctx = actionContext(payload);
  const issueKey = input.issueKey || ctx.issueKey;
  if (!issueKey) return { error: 'No work item key. Ask the user which deviation to score.' };

  const clamp = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n))) : fallback;
  };
  const s = clamp(input.severity, 3);
  const o = clamp(input.occurrence, 3);
  const d = clamp(input.detection, 3);
  const rpn = s * o * d;
  const riskClass = classify(rpn, s);

  let issue = null;
  try {
    const data = await readIssue(issueKey);
    const text = `${data.fields?.summary || ''} ${plainText(data.fields?.description)}`;
    issue = {
      key: data.key,
      summary: data.fields?.summary || '',
      projectKey: data.fields?.project?.key || '',
      status: data.fields?.status?.name || '',
      ageDays: ageInDays(data.fields?.created),
      patientSafety: PATIENT_SAFETY.test(text),
    };
  } catch (e) {
    issue = { key: issueKey, error: e.message };
  }

  return {
    issue,
    scores: { severity: s, occurrence: o, detection: d, rpn },
    riskClass,
    steps: SOP_STEPS[riskClass],
    rationale:
      `Severity ${s} x Occurrence ${o} x Detection ${d} = RPN ${rpn}, a ${riskClass} deviation.` +
      (issue?.patientSafety
        ? ' The text carries a patient-safety signal, so treat it as safety-relevant.'
        : ''),
  };
};

// Job B: the trend check the SOP asks for.
export const findRepeats = async (payload) => {
  const input = actionInput(payload);
  const ctx = actionContext(payload);
  let projectKey = input.projectKey || ctx.projectKey;
  let keywords = input.keywords
    ? String(input.keywords).split(',')
    : [];
  let currentKey = input.issueKey || null;

  if (currentKey && keywords.length === 0) {
    try {
      const data = await readIssue(currentKey);
      projectKey = projectKey || data.fields?.project?.key;
      keywords = keywordsFromText(data.fields?.summary);
    } catch (e) {
      return { error: `Could not read ${currentKey}: ${e.message}` };
    }
  }

  if (!projectKey) return { error: 'No project key and no work item to search from.' };
  const result = await searchSimilar(projectKey, keywords, currentKey);
  return {
    projectKey,
    keywords,
    ...result,
    note:
      result.total === 0
        ? 'No earlier deviation in this project matches, so this looks like the first recorded occurrence.'
        : 'These are the earlier deviations with the same failure, which is the trend check the SOP asks for.',
  };
};

export const handler = resolver.getDefinitions();
