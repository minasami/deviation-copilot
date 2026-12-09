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

export const handler = resolver.getDefinitions();
