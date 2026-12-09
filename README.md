# Deviation Copilot for Jira

A Forge app for pharma QA teams. It turns a deviation work item into a scored,
SOP-driven investigation, and raises the CAPA when one is needed.

Built for Atlassian Codegeist 2026.

![Deviation Copilot panel on a deviation work item](docs/panel.png)

## The problem

A deviation in a GMP plant (a batch out of specification, an environmental
monitoring excursion, a sealing fault) has to be triaged the same way every
time: score the risk, decide how deep the investigation goes, check whether the
same thing has happened before, and open a CAPA if it is a repeat. Most QA teams
do that in spreadsheets and email, so the score lives nowhere near the work item
and the trend check is the step that gets skipped.

## What the app does

On the deviation work item itself:

- **Score.** Severity, occurrence and detection pickers produce an RPN and a
  risk band (Minor / Major / Critical).
- **Required steps.** The SOP steps for that band are listed on the panel, so the
  investigator sees what the procedure requires without opening the SOP.
- **Patient-safety flag.** If the summary carries a patient-safety term the panel
  says so and points at immediate escalation.
- **Similar deviations.** Searches past work items in the same project for the
  same failure, which is the trend check the SOP asks for. An empty result is a
  valid answer: this is the first time.
- **Raise the CAPA.** Creates the linked CAPA work item and relates it to the
  deviation in one click.

## Ask it instead of clicking (Rovo agent)

The app also ships a Rovo agent, "Deviation Triage", so the same SOP work is
reachable from the Ask Rovo panel beside the work item. It has three actions and
no other powers:

- `list-deviations` - open deviations in the project.
- `score-deviation` - RPN, risk band and SOP steps for one work item and three scores.
- `find-repeats` - earlier work items with the same failure.

The agent's instructions are narrow: report only what the actions return, never
invent batch numbers, product names or regulatory conclusions, and say the
patient-safety case out loud rather than burying it in a paragraph.

![Deviation Triage Rovo agent scoring a work item](docs/rovo-agent.png)

A settings page in Jira administration explains the scoring and where the app
lives.

## How it is built

- Forge, UI Kit (`@forge/react`), Node 24 runtime.
- `jira:issuePanel` renders the panel on the work item; `jira:adminPage` renders
  the settings page.
- One resolver (`src/index.js`) exposes `assess`, `findSimilar` and `createCapa`.
- `rovo:agent` declares the Deviation Triage agent; three `action` modules call
  the `listDeviations`, `scoreDeviation` and `findRepeats` functions, which share
  the panel's scoring code so the agent and the panel cannot drift apart.
- Jira REST calls go through `@forge/api` with a tagged `route` template.
- Scopes: `read:jira-work`, `write:jira-work`. No external services, no data
  leaves Jira, nothing is stored outside the site.

## Install it from the installation link

The app is shared through a Forge installation link, so a Jira admin can install
it on any site without the CLI:

https://developer.atlassian.com/console/install/a73a4abd-c67b-4384-a916-d2a9e849fa0b?signature=AYABeMX%2B5ODFdGL3aBVodCi05tUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBYE2KWv9mr7%2F5fzSGpzKNkwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJKSw1yvH6mBuYjk8AIBEIA7tY7HTOepOa99L6Jbr3NhgQdHEzkjW%2FypMLbK6bmeS7cNnXII9bQ7OpKjG%2FxJM5DZzXycuGpbWISXApcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFbTZAjUS1919VxhB59v1BIAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDts8jsNF2C059QjxAgEQgDsteiQY7OTHG0vOBt8JbSQ%2BBnOvHmYIB7KGh1NcWWtnDbduOX4ycFEk9%2F77ZcvpJkvlEO%2FbH9Q85CWAUAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX4YPS3idLXXpdHUNxI2khIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzfwiAFatDM8eAznMkCARCAO%2BkZ53nwvBH4mskvV7Scx8P4tJnuQpwxmmJJjs%2FeDXuv3%2Bw0Ns1QDZODs6sx28y%2BhjVoCHaDbsbnyPCRAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPVHwt2yuJV76O2sWD7gJ67%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJUFSCZkMoW9XbUpUztMWYKCAxzq6d%2FaPiSXCmN9e6TIpOAQW2Dw%2B8ZfWJ5XjLhxi5o9fnei2%2FE0G%2F%2B7Am45ba6Ra4%3D&product=jira

Pick the site, install it on Jira, then open a work item in a project with
deviations. The panel is hidden by default: open the apps button under the work
item title, pick Deviation Copilot, then the panel's "..." menu and "Show for
all work items" to pin it. To try the Rovo agent, open the Ask Rovo panel beside
the work item, switch the agent to "Deviation Triage", and ask it to score a
deviation or list the ones that are late.

## Run it on your own site

```
npm install
forge register          # creates your own app id
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product Jira
```

The panel is hidden by default in the current work item view. Open the apps
button under the title, pick Deviation Copilot, then the panel's "..." menu and
"Show for all work items" to pin it for the project.

## Demo data

The screenshots and video use a throwaway Jira site with synthetic deviations.
No real company, batch, patient or product data is used anywhere in this repo.

## License

MIT, see LICENSE.
