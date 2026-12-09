import React, { useEffect, useState } from 'react';
import { invoke, view } from '@forge/bridge';
import ForgeReconciler, {
  Stack, Box, Heading, Text, Button, Select, SectionMessage, Spinner,
  Lozenge, List, ListItem, Strong, Inline, Label, ButtonGroup,
} from '@forge/react';

const SCORES = [1, 2, 3, 4, 5].map((n) => ({ label: String(n), value: String(n) }));
const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'from', 'was', 'were', 'that', 'this', 'into', 'during', 'after', 'before', 'batch', 'deviation']);

const appearance = { Critical: 'removed', Major: 'moved', Minor: 'success' };

const keywordsFrom = (summary) =>
  String(summary || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w))
    .slice(0, 4);

const App = () => {
  const [issueKey, setIssueKey] = useState(null);
  const [severity, setSeverity] = useState('3');
  const [occurrence, setOccurrence] = useState('3');
  const [detection, setDetection] = useState('3');
  const [result, setResult] = useState(null);
  const [similar, setSimilar] = useState(null);
  const [capa, setCapa] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    view.getContext().then((ctx) => setIssueKey(ctx?.extension?.issue?.key || null));
  }, []);

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e?.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const assess = () =>
    run(async () => {
      const payload = await invoke('assess', { issueKey, severity, occurrence, detection });
      setResult(payload);
      setSimilar(null);
      setCapa(null);
    });

  const findSimilar = () =>
    run(async () => {
      const payload = await invoke('findSimilar', {
        projectKey: result.issue.projectKey,
        keywords: keywordsFrom(result.issue.summary),
        currentKey: result.issue.key,
      });
      setSimilar(payload);
    });

  const createCapa = () =>
    run(async () => {
      const created = await invoke('createCapa', {
        projectKey: result.issue.projectKey,
        sourceKey: result.issue.key,
        summary: result.issue.summary,
        riskClass: result.riskClass,
        steps: result.steps,
      });
      setCapa(created);
    });

  if (!issueKey) return <Spinner label="Loading issue" />;

  return (
    <Stack space="space.150">
      <Text>
        Score this deviation against the risk matrix, get the investigation steps your SOP
        requires, check for the same problem in past deviations, then raise the CAPA.
      </Text>

      <Inline space="space.100" alignBlock="end">
        <Stack space="space.050">
          <Label labelFor="severity">Severity</Label>
          <Select inputId="severity" options={SCORES} value={{ label: severity, value: severity }} onChange={(o) => setSeverity(o.value)} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="occurrence">Occurrence</Label>
          <Select inputId="occurrence" options={SCORES} value={{ label: occurrence, value: occurrence }} onChange={(o) => setOccurrence(o.value)} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="detection">Detection</Label>
          <Select inputId="detection" options={SCORES} value={{ label: detection, value: detection }} onChange={(o) => setDetection(o.value)} />
        </Stack>
      </Inline>

      <ButtonGroup>
        <Button appearance="primary" onClick={assess} isDisabled={busy}>
          {busy ? 'Working...' : 'Score and get the SOP steps'}
        </Button>
      </ButtonGroup>

      {error && <SectionMessage appearance="error" title="That did not work">{error}</SectionMessage>}

      {result && (
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center">
            <Strong>{result.riskClass} deviation</Strong>
            <Lozenge appearance={appearance[result.riskClass]}>RPN {result.scores.rpn}</Lozenge>
            <Text>{result.issue.key}</Text>
          </Inline>
          <Text>{result.rationale}</Text>
          {result.patientSafety && (
            <SectionMessage appearance="warning" title="Patient-safety signal">
              The issue text mentions something that can reach a patient. Escalate to the QP and treat the timeline as Critical.
            </SectionMessage>
          )}
          <Heading size="small">Required steps</Heading>
          <List>
            {result.steps.map((step) => (
              <ListItem key={step}>{step}</ListItem>
            ))}
          </List>

          <ButtonGroup>
            <Button onClick={findSimilar} isDisabled={busy}>Find similar deviations</Button>
            <Button appearance="warning" onClick={createCapa} isDisabled={busy || Boolean(capa)}>
              {capa ? `CAPA ${capa.key} created` : 'Create CAPA'}
            </Button>
          </ButtonGroup>

          {similar && (
            <Box>
              <Heading size="small">Similar deviations in {result.issue.projectKey}</Heading>
              {similar.issues.length === 0 ? (
                <Text>No earlier deviation in this project matches those keywords. That weakens the "repeat" case but not the deviation itself.</Text>
              ) : (
                <List>
                  {similar.issues.map((i) => (
                    <ListItem key={i.key}>
                      {i.key} {i.summary} ({i.status})
                    </ListItem>
                  ))}
                </List>
              )}
            </Box>
          )}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);

export default App;
