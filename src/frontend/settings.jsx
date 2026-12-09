import React from 'react';
import ForgeReconciler, { Stack, Heading, Text, List, ListItem, Strong, Lozenge } from '@forge/react';

const Settings = () => (
  <Stack space="space.200">
    <Heading size="medium">Deviation Copilot settings</Heading>
    <Text>
      This app scores a deviation with the standard risk matrix and maps the score to the
      investigation steps your SOP requires. It reads and writes only the Jira issues in this site.
    </Text>
    <Heading size="small">Risk classes</Heading>
    <List>
      <ListItem><Strong>Critical</Strong> severity 4-5, or RPN 100 and above <Lozenge appearance="removed">escalate</Lozenge></ListItem>
      <ListItem><Strong>Major</Strong> RPN 50-99 <Lozenge appearance="moved">investigate</Lozenge></ListItem>
      <ListItem><Strong>Minor</Strong> RPN under 50 <Lozenge appearance="success">record</Lozenge></ListItem>
    </List>
    <Heading size="small">What the app can do</Heading>
    <List>
      <ListItem>Score a deviation from its issue panel and show the required steps</ListItem>
      <ListItem>Flag patient-safety wording in the issue text</ListItem>
      <ListItem>Search the project for earlier deviations with the same keywords</ListItem>
      <ListItem>Raise a linked CAPA task with the steps written into its description</ListItem>
    </List>
    <Text>
      No patient data is stored by the app. Everything it shows comes from the Jira issue you open.
    </Text>
  </Stack>
);

ForgeReconciler.render(<React.StrictMode><Settings /></React.StrictMode>);

export default Settings;
